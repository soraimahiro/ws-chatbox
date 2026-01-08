import asyncio
import websockets
import json
import sys

class Colors:
    GREEN = "\033[92m"
    RESET = "\033[0m"
    CYAN = "\033[96m"
    RED = "\033[91m"

class ConsoleUI:
    """Handles formatting and printing to the console."""
    
    @staticmethod
    def print_message(data, my_username=None):
        msg_type = data.get("type")
        
        # Clear current line to prevent overlapping with input prompt
        print("\r" + " " * 80 + "\r", end="")

        if msg_type == "chat":
            sender = data['username']
            message = data['message']
            time_str = data['time']
            
            if sender == my_username:
                # Format self messages in GREEN
                print(f"{Colors.GREEN}[{time_str}] You: {message}{Colors.RESET}")
            else:
                # Format others messages normally
                print(f"[{time_str}] {sender}: {message}")

        elif msg_type == "system":
            print(f"{Colors.CYAN}[System]: {data['message']}{Colors.RESET}")
        
        elif msg_type == "error":
            print(f"{Colors.RED}[Error]: {data['message']}{Colors.RESET}")
        
        elif msg_type == "room_list":
            rooms = ", ".join(data['payload'])
            print(f"[Rooms]: {rooms}")
        
        # Re-print the prompt
        print("> ", end="", flush=True)

    @staticmethod
    def print_help():
        print("-" * 50)
        print("Commands:")
        print("  /list          -> List all rooms")
        print("  /create <name> -> Create a new room")
        print("  /join <name>   -> Join a room")
        print("  /exit          -> Disconnect")
        print("-" * 50)


class ChatClient:
    """Manages WebSocket connection and user interaction."""

    def __init__(self, uri):
        self.uri = uri
        self.websocket = None
        self.running = False

    async def connect(self):
        try:
            self.websocket = await websockets.connect(self.uri)
            self.running = True
            print("Connected to server.")
        except Exception as e:
            print(f"Connection failed: {e}")
            sys.exit(1)

    async def _send_json(self, data):
        if self.websocket:
            await self.websocket.send(json.dumps(data))

    async def login(self):
        # Use asyncio.to_thread to prevent blocking the event loop during input
        username = await asyncio.to_thread(input, "Enter Username: ")
        await self._send_json({"type": "login", "payload": username})
        self.username = username
        ConsoleUI.print_help()

    async def listen_loop(self):
        """Continuously listens for incoming messages from the server."""
        try:
            async for message in self.websocket:
                data = json.loads(message)
                ConsoleUI.print_message(data, self.username)
        except websockets.exceptions.ConnectionClosed:
            print("\nDisconnected from server.")
            self.running = False

    async def input_loop(self):
        print("Commands: /list, /create <name>, /join <name>, /exit")
        print("> ", end="", flush=True)
        
        while self.running:
            # Using to_thread is crucial here for async compatibility
            text = await asyncio.to_thread(input)
            sys.stdout.write("\033[F\033[K")
            sys.stdout.flush()
            text = text.strip()

            if not text:
                print("> ", end="", flush=True)
                continue

            if text == "/exit":
                print("Exiting...")
                self.running = False
                await self.websocket.close()
                break

            elif text == "/list":
                await self._send_json({"type": "list_rooms"})

            elif text.startswith("/create "):
                room_name = text.split(" ", 1)[1]
                await self._send_json({"type": "create_room", "payload": room_name})

            elif text.startswith("/join "):
                room_name = text.split(" ", 1)[1]
                await self._send_json({"type": "join_room", "payload": room_name})

            else:
                # Treat as normal chat message
                await self._send_json({"type": "message", "payload": text})
            
            # Re-print prompt after sending
            if self.running:
                print("> ", end="", flush=True)

    async def start(self):
        await self.connect()
        await self.login()

        # Run listen and input loops concurrently
        await asyncio.gather(self.listen_loop(), self.input_loop())

if __name__ == "__main__":
    client = ChatClient("ws://localhost:1234")
    try:
        asyncio.run(client.start())
    except KeyboardInterrupt:
        print("\nForce closed by user.")