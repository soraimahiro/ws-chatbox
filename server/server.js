import { WebSocketServer, WebSocket } from 'ws';

function sendJson(ws, data) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
    }
}

class ChatRoomManager {
    constructor() {
        // Storage: Map<RoomName, Set<ClientObject>>
        this.rooms = new Map();
        this.createRoom('Lobby');
    }

    // Returns a list of all room names
    getRoomList() {
        return Array.from(this.rooms.keys());
    }

    // Creates a new room. Returns true if successful, false if exists.
    createRoom(roomName) {
        if (this.rooms.has(roomName)) {
            return false;
        }
        this.rooms.set(roomName, new Set());
        return true;
    }

    // Checks if a room exists
    hasRoom(roomName) {
        return this.rooms.has(roomName);
    }

    // Adds a client to a room. Returns true if successful.
    joinRoom(roomName, client) {
        if (!this.rooms.has(roomName)) {
            return false;
        }
        this.rooms.get(roomName).add(client);
        return true;
    }

    // Removes a client from a specific room
    leaveRoom(roomName, client) {
        if (this.rooms.has(roomName)) {
            this.rooms.get(roomName).delete(client);
        }
    }

    // Returns the Set of clients in a room (for broadcasting)
    getClientsInRoom(roomName) {
        return this.rooms.get(roomName) || new Set();
    }
}

class ChatServer {
    constructor(port) {
        this.wss = new WebSocketServer({ port });
        this.roomManager = new ChatRoomManager();

        this.wss.on('connection', (ws) => this.handleConnection(ws));
        
        console.log(`Server started on port ${port}`);
    }

    handleConnection(ws) {
        // Initialize client state directly on the ws object
        ws.username = null;
        ws.currentRoom = null;   // Not in any room initially

        // Add to default room logic
        this.roomManager.joinRoom('unknown', ws);

        console.log('New client connected.');

        ws.on('message', (rawData) => this.handleMessage(ws, rawData));
        ws.on('close', () => this.handleDisconnect(ws));
    }

    handleMessage(ws, rawData) {
        try {
            const data = JSON.parse(rawData);
            const { type, payload } = data;

            if (ws.username === null) {
                if (type === 'login') {
                    this.performLogin(ws, payload);
                } 
                else {
                    sendJson(ws, { type: 'error', message: 'Registration required. Please login first.' });
                }
                return;
            }

            switch (type) {
                case 'list_rooms':
                    const list = this.roomManager.getRoomList();
                    sendJson(ws, { type: 'room_list', payload: list });
                    break;

                case 'create_room':
                    const success = this.roomManager.createRoom(payload);
                    if (success) {
                        sendJson(ws, { type: 'system', message: `Room [${payload}] created.` });
                    } else {
                        sendJson(ws, { type: 'error', message: 'Room already exists.' });
                    }
                    break;

                case 'join_room':
                    if (!this.roomManager.hasRoom(payload)) {
                        sendJson(ws, { type: 'error', message: 'Room not found.' });
                        return;
                    }

                    // Logic: Leave old room -> Join new room
                    const oldRoom = ws.currentRoom;
                    this.roomManager.leaveRoom(oldRoom, ws);
                    this.broadcastToRoom(oldRoom, { type: 'system', message: `${ws.username} left.` });

                    ws.currentRoom = payload;
                    this.roomManager.joinRoom(payload, ws);
                    
                    sendJson(ws, { type: 'system', message: `Joined room [${newRoomName}].` });
                    this.broadcastToRoom(newRoomName, { type: 'system', message: `${ws.username} joined.` }, ws);
                    break;

                case 'message':
                    this.broadcastToRoom(ws.currentRoom, {
                        type: 'chat',
                        username: ws.username,
                        message: payload,
                        time: new Date().toLocaleTimeString()
                    });
                    break;

                default:
                    sendJson(ws, { type: 'error', message: 'Unknown command.' });
            }

        } catch (error) {
            console.error('Failed to parse message:', error);
        }
    }

    performLogin(ws, username) {
        if (!username || username.trim() === "") {
            sendJson(ws, { type: 'error', message: 'Username cannot be empty.' });
            return;
        }

        ws.username = username;
        ws.currentRoom = 'Lobby';
        this.roomManager.joinRoom('Lobby', ws);

        sendJson(ws, { type: 'system', message: `Welcome ${ws.username}. You have joined [Lobby].` });
        
        // Notify others in Lobby (exclude self)
        this.broadcastToRoom('Lobby', { type: 'system', message: `${ws.username} joined the lobby.` }, ws);
        
        console.log(`User registered: ${username}`);
    }

    handleDisconnect(ws) {
        if (ws.isRegistered && ws.currentRoom) {
            this.roomManager.leaveRoom(ws.currentRoom, ws);
            this.broadcastToRoom(ws.currentRoom, { type: 'system', message: `${ws.username} disconnected.` });
            console.log(`User ${ws.username} disconnected.`);
        } 
        else {
            console.log('Unregistered connection closed.');
        }
    }

    // Helper to broadcast JSON to all clients in a room
    broadcastToRoom(roomName, data, excludeClient = null) {
        const clients = this.roomManager.getClientsInRoom(roomName);

        clients.forEach(client => {
            if(client !== excludeClient){
                sendJson(client, data);
            }
        });
    }
}

// Start Server
new ChatServer(1234);