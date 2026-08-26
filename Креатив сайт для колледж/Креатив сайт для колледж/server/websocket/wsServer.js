/**
 * CreativeEdu — WebSocket Сервер
 * Совместная доска в реальном времени и уведомления
 * 
 * Безопасность: ограничение частоты, проверка размера сообщений, авторизация по cookie
 */
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const url = require('url');
const cookie = require('cookie');

// Настройки ограничения частоты
const MAX_MESSAGES_PER_SECOND = 30;
const MAX_MESSAGE_SIZE = 64 * 1024; // 64KB
const RATE_LIMIT_WINDOW_MS = 1000;

class WSServer {
  constructor(server) {
    this.wss = new WebSocket.Server({ server, path: '/ws', maxPayload: MAX_MESSAGE_SIZE });
    this.rooms = new Map();
    this.clients = new Map();
    this.init();
  }

  init() {
    this.wss.on('connection', (ws, req) => {
      let user = null;

      // ─── Авторизация по cookie (основной способ) или параметру URL (запасной) ───
      try {
        const cookies = cookie.parse(req.headers.cookie || '');
        const token = cookies.access_token;
        if (token) {
          const decoded = jwt.verify(token, config.jwt.secret);
          user = { id: decoded.userId, role: decoded.role };
        }
      } catch (e) { /* пробуем параметр URL */ }

      // Запасной вариант — токен в параметре URL
      if (!user) {
        try {
          const params = url.parse(req.url, true).query;
          if (params.token) {
            const decoded = jwt.verify(params.token, config.jwt.secret);
            user = { id: decoded.userId, role: decoded.role };
          }
        } catch (e) { /* анонимный пользователь */ }
      }

      const clientId = user ? user.id : `anon_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      ws.clientId = clientId;
      ws.user = user;
      this.clients.set(clientId, ws);

      // ─── Состояние ограничителя частоты ───
      ws.messageCount = 0;
      ws.rateLimitReset = Date.now() + RATE_LIMIT_WINDOW_MS;
      ws.rateLimitWarnings = 0;

      ws.isAlive = true;
      ws.on('pong', () => { ws.isAlive = true; });

      ws.on('message', (data) => {
        // ─── Проверка ограничения частоты ───
        const now = Date.now();
        if (now > ws.rateLimitReset) {
          ws.messageCount = 0;
          ws.rateLimitReset = now + RATE_LIMIT_WINDOW_MS;
        }
        ws.messageCount++;

        if (ws.messageCount > MAX_MESSAGES_PER_SECOND) {
          ws.rateLimitWarnings++;
          if (ws.rateLimitWarnings >= 3) {
            ws.close(1008, 'Повторное превышение лимита сообщений');
            return;
          }
          ws.send(JSON.stringify({ type: 'error', message: 'Превышен лимит сообщений. Сбавьте темп.' }));
          return;
        }

        // ─── Проверка размера сообщения ───
        if (data.length > MAX_MESSAGE_SIZE) {
          ws.send(JSON.stringify({ type: 'error', message: 'Сообщение слишком большое' }));
          return;
        }

        try {
          const msg = JSON.parse(data);
          this.handleMessage(ws, msg);
        } catch (e) {
          ws.send(JSON.stringify({ type: 'error', message: 'Неверный формат сообщения' }));
        }
      });

      ws.on('close', () => {
        this.clients.delete(clientId);
        // Выход из всех комнат
        for (const [roomId, members] of this.rooms) {
          if (members.has(clientId)) {
            members.delete(clientId);
            this.broadcastToRoom(roomId, { type: 'user_left', userId: clientId }, clientId);
            if (members.size === 0) this.rooms.delete(roomId);
          }
        }
      });

      ws.send(JSON.stringify({ type: 'connected', clientId }));
    });

    // Heartbeat (проверка активности)
    setInterval(() => {
      this.wss.clients.forEach((ws) => {
        if (!ws.isAlive) return ws.terminate();
        ws.isAlive = false;
        ws.ping();
      });
    }, 30000);
  }

  handleMessage(ws, msg) {
    // Проверяем формат roomId, чтобы исключить инъекции
    if (msg.roomId && (typeof msg.roomId !== 'string' || msg.roomId.length > 100)) {
      ws.send(JSON.stringify({ type: 'error', message: 'Неверный ID комнаты' }));
      return;
    }

    switch (msg.type) {
      case 'join_room':
        this.joinRoom(ws, msg.roomId);
        break;
      case 'leave_room':
        this.leaveRoom(ws, msg.roomId);
        break;
      case 'draw':
        if (!this.isInRoom(ws.clientId, msg.roomId)) return;
        this.broadcastToRoom(msg.roomId, { type: 'draw', data: msg.data, userId: ws.clientId }, ws.clientId);
        break;
      case 'cursor_move':
        if (!this.isInRoom(ws.clientId, msg.roomId)) return;
        this.broadcastToRoom(msg.roomId, { type: 'cursor_move', x: msg.x, y: msg.y, userId: ws.clientId }, ws.clientId);
        break;
      case 'canvas_clear':
        if (!this.isInRoom(ws.clientId, msg.roomId)) return;
        this.broadcastToRoom(msg.roomId, { type: 'canvas_clear', userId: ws.clientId }, ws.clientId);
        break;
      case 'undo':
      case 'redo':
        if (!this.isInRoom(ws.clientId, msg.roomId)) return;
        this.broadcastToRoom(msg.roomId, { type: msg.type, userId: ws.clientId }, ws.clientId);
        break;
    }
  }

  // Перед рассылкой проверяем, что клиент состоит в комнате
  isInRoom(clientId, roomId) {
    const room = this.rooms.get(roomId);
    return room && room.has(clientId);
  }

  joinRoom(ws, roomId) {
    if (!roomId) return;
    if (!this.rooms.has(roomId)) this.rooms.set(roomId, new Set());
    this.rooms.get(roomId).add(ws.clientId);
    this.broadcastToRoom(roomId, { type: 'user_joined', userId: ws.clientId, users: Array.from(this.rooms.get(roomId)) });
  }

  leaveRoom(ws, roomId) {
    const room = this.rooms.get(roomId);
    if (room) {
      room.delete(ws.clientId);
      this.broadcastToRoom(roomId, { type: 'user_left', userId: ws.clientId });
      if (room.size === 0) this.rooms.delete(roomId);
    }
  }

  broadcastToRoom(roomId, message, excludeId = null) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const data = JSON.stringify(message);
    for (const clientId of room) {
      if (clientId === excludeId) continue;
      const client = this.clients.get(clientId);
      if (client && client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    }
  }

  sendToUser(userId, message) {
    const client = this.clients.get(userId);
    if (client && client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  }
}

module.exports = WSServer;
