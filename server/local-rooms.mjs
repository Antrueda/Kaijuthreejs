import { createSocket } from 'node:dgram';
import { WebSocketServer } from 'ws';

/**
 * Rooms for `npm run sala`: the game is served from this computer and everything the two players
 * say to each other passes through here, so on the same network nothing travels over the internet.
 * Close codes the game understands: 4001 code in use, 4004 no such room, 4009 room full, 4000 the other left.
 */
export function attachRooms(httpServer) {
  const rooms = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, 'http://local');
    if (url.pathname !== '/sala-local') return;
    // Only pages served from here.
    if (URL.parse(request.headers.origin ?? '')?.host !== request.headers.host) return socket.destroy();
    wss.handleUpgrade(request, socket, head, (ws) => {
      const code = url.searchParams.get('codigo') ?? '';
      const room = rooms.get(code);
      ws.on('error', () => ws.terminate());
      if (url.searchParams.has('crear')) {
        if (room || !/^[A-Z0-9]{5}$/.test(code)) return ws.close(4001);
        rooms.set(code, { host: ws, guest: null });
        ws.on('close', () => {
          rooms.get(code)?.guest?.close(4000);
          rooms.delete(code);
        });
        ws.on('message', (data, isBinary) => rooms.get(code)?.guest?.send(data, { binary: isBinary }));
        return ws.send('sala');
      }
      if (!room) return ws.close(4004);
      if (room.guest) return ws.close(4009);
      room.guest = ws;
      ws.on('close', () => room.host.close(4000));
      ws.on('message', (data, isBinary) => room.host.send(data, { binary: isBinary }));
      ws.send('rival');
      room.host.send('rival');
    });
  });
  // Tunnels and routers drop connections that stay silent while the host waits.
  const keepAlive = setInterval(() => wss.clients.forEach((ws) => ws.ping()), 30_000);
  httpServer.on('close', () => clearInterval(keepAlive));
}

/** Address of this computer on its network. Choosing a route for a datagram socket sends nothing. */
function lanAddress() {
  return new Promise((resolve) => {
    const socket = createSocket('udp4');
    const done = (address) => { socket.close(); resolve(address); };
    socket.on('error', () => done(null));
    socket.connect(53, '1.1.1.1', () => done(socket.address().address));
  });
}

export function localRooms() {
  return {
    name: 'local-rooms',
    configurePreviewServer(server) {
      attachRooms(server.httpServer);
      // The room link is copied from the address bar, and "localhost" is useless on another device.
      server.middlewares.use(async (request, response, next) => {
        const [name, port] = (request.headers.host ?? '').split(':');
        const address = ['localhost', '127.0.0.1'].includes(name) && request.url.split('?')[0] === '/' && await lanAddress();
        if (!address) return next();
        response.writeHead(302, { Location: `http://${address}:${port}${request.url}`, 'Cache-Control': 'no-store' }).end();
      });
    },
  };
}
