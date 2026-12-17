#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{Manager, RunEvent};

/// Handle to the bundled engine process (engine.exe next to the app).
struct EngineHandle(Mutex<Option<Child>>);

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let exe_dir = app
                .path()
                .current_exe()?
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_default();

            let engine = exe_dir.join(if cfg!(windows) { "engine.exe" } else { "engine" });
            if engine.exists() {
                match Command::new(&engine)
                    .current_dir(&exe_dir)
                    // Keep account data beside the portable app.
                    .env("ENGINE_DATA_DIR", exe_dir.join("data"))
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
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
