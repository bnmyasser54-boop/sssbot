#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::io::{BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{Manager, RunEvent};

/// Handle to the bundled engine process (engine.exe next to the app).
struct EngineHandle(Mutex<Option<Child>>);

/// Native file picker for the Silkroad client (invoked by the UI's Browse button).
#[tauri::command]
fn pick_game_exe() -> Option<String> {
    rfd::FileDialog::new()
        .add_filter("Silkroad client", &["exe"])
        .set_title("Select sro_client.exe")
        .pick_file()
        .map(|p| p.to_string_lossy().to_string())
}

/// The release ships `engine.exe.xz` (keeps the download small); decompress it
/// once on first run. Returns the engine path when it exists afterwards.
fn ensure_engine_exe(dir: &Path) -> Option<PathBuf> {
    let exe = dir.join(if cfg!(windows) { "engine.exe" } else { "engine" });
    if exe.exists() {
        return Some(exe);
    }
    let packed = dir.join("engine.exe.xz");
    if !packed.exists() {
        return None;
    }

    let tmp = dir.join("engine.exe.tmp");
    let result = (|| -> std::io::Result<()> {
        let input = fs::File::open(&packed)?;
        let mut decoder = BufReader::new(xz2::read::XzDecoder::new(input));
        let mut output = fs::File::create(&tmp)?;
        std::io::copy(&mut decoder, &mut output)?;
        output.flush()?;
        Ok(())
    })();

    match result {
        Ok(()) => {
            let _ = fs::rename(&tmp, &exe);
            if exe.exists() {
                let _ = fs::remove_file(&packed); // no longer needed
                return Some(exe);
            }
            None
        }
        Err(err) => {
            let _ = fs::remove_file(&tmp);
            let _ = fs::write(
                dir.join("first-run.log"),
                format!("engine extraction failed: {err}\n"),
            );
            None
        }
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![pick_game_exe])
        .setup(|app| {
            let exe_dir = std::env::current_exe()?
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_default();

            let engine = ensure_engine_exe(&exe_dir).unwrap_or_else(|| {
                exe_dir.join(if cfg!(windows) { "engine.exe" } else { "engine" })
            });

            if engine.exists() {
                // Capture engine console output into data/engine.log (append,
                // trimmed when it grows past 5 MB) — the UI only sees account
                // logs, so this file is the debugging trail.
                let data_dir = exe_dir.join("data");
                let _ = std::fs::create_dir_all(&data_dir);
                let log_path = data_dir.join("engine.log");
                if let Ok(meta) = std::fs::metadata(&log_path) {
                    if meta.len() > 5 * 1024 * 1024 {
                        let _ = std::fs::remove_file(&log_path);
                    }
                }
                let log_out = std::fs::OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(&log_path)
                    .ok();
                let log_err = log_out.as_ref().and_then(|f| f.try_clone().ok());

                let mut cmd = Command::new(&engine);
                cmd.current_dir(&exe_dir)
                    // Keep account data beside the portable app.
                    .env("ENGINE_DATA_DIR", exe_dir.join("data"));
                match (log_out, log_err) {
                    (Some(out), Some(err)) => {
                        cmd.stdout(out).stderr(err);
                    }
                    _ => {
                        cmd.stdout(Stdio::null()).stderr(Stdio::null());
                    }
                }
                match cmd.spawn()
                {
                    Ok(child) => {
                        app.manage(EngineHandle(Mutex::new(Some(child))));
                        println!("[hub] engine started: {engine:?}");
                    }
                    Err(err) => eprintln!("[hub] failed to start engine: {err}"),
                }
            } else {
                // Dev mode: run `npm run dev:engine` yourself.
                eprintln!("[hub] engine binary not found next to the app ({engine:?})");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Silkroad Hub")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if let Some(handle) = app.try_state::<EngineHandle>() {
                    if let Ok(mut guard) = handle.0.lock() {
                        if let Some(mut child) = guard.take() {
                            let _ = child.kill();
                        }
                    }
                }
            }
        });
}
