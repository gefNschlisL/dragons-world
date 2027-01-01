import { Peer, type DataConnection } from 'peerjs';
import type { World } from './shared';
import type { Stats } from '../status/stats';

/** Where a player's dragon is, as it travels to the others. */
export type Pose = { x: number; y: number; z: number; rx: number; ry: number; rz: number; flying: boolean };
export type Message = { from: string; host: boolean; pose: Pose; stats: Stats; world: World };

const PREFIX = 'dragons-world-'; // keeps our codes apart from other games on the same free server

/**
 * A game shared between friends, browser to browser (PeerJS, free). The one who opens it
 * is the host: everyone connects to the host, who passes each message on to the others.
 */
export function createConnection(onMessage: (message: Message) => void, onLeave: (from: string) => void, onStatus: (text: string) => void) {
  const me = Math.random().toString(36).slice(2, 8);
  const others = new Set<DataConnection>();
  let peer: Peer | undefined;
  let hosting = false;

  function listen(connection: DataConnection): void {
    let from = '';
    connection.on('open', () => {
      others.add(connection);
      onStatus(hosting ? 'חבר הצטרף!' : 'התחברת!');
    });
    connection.on('data', (data) => {
      const message = data as Message;
      if (hosting) {
        from = message.from;
        for (const other of others) if (other !== connection) other.send(message);
      }
      onMessage(message);
    });
    connection.on('close', () => {
      others.delete(connection);
      if (from) onLeave(from);
      if (!hosting) onStatus('המשחק של החבר נסגר');
    });
  }

  function start(id?: string): Peer {
    peer?.destroy();
    others.clear();
    peer = id ? new Peer(id) : new Peer();
    peer.on('error', (error) => onStatus(error.type === 'peer-unavailable' ? 'אין משחק עם הקוד הזה' : 'החיבור נכשל, נסי שוב'));
    return peer;
  }

  /** Opens a game, and gives the code friends need. */
  function host(onCode: (code: string) => void): void {
    hosting = true;
    const code = String(Math.floor(10000 + Math.random() * 90000));
    onStatus('פותח משחק...');
    start(PREFIX + code)
      .on('open', () => onCode(code))
      .on('connection', listen);
  }

  function join(code: string): void {
    hosting = false;
    onStatus('מתחבר...');
    const joining = start();
    joining.on('open', () => listen(joining.connect(PREFIX + code)));
  }

  function send(pose: Pose, stats: Stats, world: World): void {
    for (const other of others) other.send({ from: me, host: hosting, pose, stats, world } satisfies Message);
  }

  return { host, join, send };
}
