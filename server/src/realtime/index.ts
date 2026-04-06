import { Server as SocketIOServer } from 'socket.io';
import type { Server as HttpServer } from 'http';
import type { FastifyInstance } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    io?: SocketIOServer;
  }
}

export function setupSocketIO(httpServer: HttpServer, app: FastifyInstance): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'],
  });

  // Authentication middleware
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const decoded = app.jwt.verify<{ id: string; phone: string; role: string }>(token);
      socket.data.userId = decoded.id;
      socket.data.role = decoded.role;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    console.log(`[Socket.IO] User connected: ${userId}`);

    // Join personal room
    socket.join(`user:${userId}`);

    // Helper location update — update DB and join geo room
    socket.on('location:update', async (data: { latitude: number; longitude: number }) => {
      await app.prisma.user.update({
        where: { id: userId },
        data: {
          lastLatitude: data.latitude,
          lastLongitude: data.longitude,
          lastLocationAt: new Date(),
        },
      });

      // Join geo broadcast room for nearby notifications
      socket.join('geo:nearby');
    });

    // Join a help request room (for real-time location sharing)
    socket.on('request:join', (requestId: string) => {
      socket.join(`request:${requestId}`);
      console.log(`[Socket.IO] User ${userId} joined request room: ${requestId}`);
    });

    // Leave a help request room
    socket.on('request:leave', (requestId: string) => {
      socket.leave(`request:${requestId}`);
    });

    // Real-time location sharing within a request
    socket.on('request:location', (data: { requestId: string; latitude: number; longitude: number }) => {
      // Broadcast to other participants in the request room
      socket.to(`request:${data.requestId}`).emit('request:location', {
        userId,
        latitude: data.latitude,
        longitude: data.longitude,
        timestamp: Date.now(),
      });
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] User disconnected: ${userId}`);
    });
  });

  return io;
}
