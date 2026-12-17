import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { Account, ChatChannel } from '../types';
import { PAGE_BY_KEY } from '../data/mock';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, GroupBox, Select, TextInput, cx } from '../components/ui';

type ChannelTab = ChatChannel | 'all';

const TABS: { key: ChannelTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'global', label: 'Global' },
  { key: 'party', label: 'Party' },
  { key: 'private', label: 'Private' },
  { key: 'notice', label: 'Notice' },
];

const CHANNEL_STYLE: Record<ChatChannel, string> = {
  global: 'text-accent-2',
  party: 'text-ok',
  private: 'text-sand',
  notice: 'text-unique',
};

export function ChatPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const [tab, setTab] = useState<ChannelTab>('all');
  const [channel, setChannel] = useState<ChatChannel>('global');
  const [target, setTarget] = useState('Yuna');
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const messages = account.chat.filter((m) => tab === 'all' || m.channel === tab);
  const counts = TABS.map((t) => ({ ...t, count: account.chat.filter((m) => t.key === 'all' || m.channel === t.key).length }));

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, tab]);

  const send = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    actions.chat(account.id, channel, channel === 'private' ? `${trimmed}` : trimmed);
    if (channel === 'private') actions.log(account.id, 'debug', `Private message sent to ${target}: ${trimmed}`);
    setText('');
  };

  return (
    <PageShell account={account} page={PAGE_BY_KEY.chat}>
      <GroupBox title="Chat" bodyClassName="p-0">
        <div className="flex items-center gap-1 overflow-x-auto border-b border-line px-2 pt-2">
          {counts.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cx(
                'relative rounded-t-md px-3 py-1.5 text-[12.5px] transition-colors duration-300',
                tab === t.key ? 'bg-panel-2 text-accent-2' : 'text-muted hover:bg-white/[0.03] hover:text-ink',
              )}
            >
              {t.label}
              <span className={cx('ml-1.5 font-mono text-[10.5px]', tab === t.key ? 'text-accent-2/80' : 'text-faint')}>{t.count}</span>
            </button>
          ))}
        </div>

        <div ref={listRef} className="h-[380px] overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-6">
          {messages.length === 0 && <div className="py-10 text-center font-sans text-muted">No messages in this channel yet.</div>}
          {messages.map((m) => (
            <div key={m.id} className="animate-fade-up flex gap-2.5">
              <span className="shrink-0 text-faint tabular-nums">{m.time}</span>
              <span className={cx('w-[58px] shrink-0 font-semibold uppercase', CHANNEL_STYLE[m.channel])}>[{m.channel}]</span>
              <span className={cx('shrink-0', m.self ? 'text-sand' : 'text-ink/90')}>{m.from}:</span>
              <span className="min-w-0 break-words text-ink/75">{m.text}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-panel-2 p-2">
          <Select
            value={channel}
            onChange={(v) => setChannel(v as ChatChannel)}
            options={[
              { value: 'global', label: 'Global' },
              { value: 'party', label: 'Party' },
              { value: 'private', label: 'Private' },
            ]}
            className="w-28"
          />
          {channel === 'private' && (
            <TextInput value={target} onChange={(e) => setTarget(e.target.value)} placeholder="To" className="w-28" />
          )}
          <TextInput
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') send();
            }}
            placeholder="Write a message..."
            className="min-w-[160px] flex-1"
          />
          <Button variant="primary" size="sm" icon={<Send size={13} />} onClick={send}>
            Send
          </Button>
        </div>
      </GroupBox>
    </PageShell>
  );
}
