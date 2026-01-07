import WebSocket from 'ws';

// 連線到 Server
const ws = new WebSocket('ws://localhost:1234');

ws.on('open', () => {
  console.log('Connected to server');
  
  // 連線成功後發送訊息
  ws.send('Hello from Node.js ESM Client!');
});

ws.on('message', (data) => {
  // 接收 Server 的回應
  console.log(`Message from server: ${data.toString()}`);
});

ws.on('close', () => {
  console.log('Disconnected from server');
});

ws.on('error', (error) => {
  console.error('Connection error:', error);
});