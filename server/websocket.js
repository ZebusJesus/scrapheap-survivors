// A small WebSocket server, written from scratch with no packages.
//
// A WebSocket starts life as an ordinary HTTP request with the header
// "Upgrade: websocket". The server answers "101 Switching Protocols", and
// from then on the same TCP connection carries FRAMES in both directions.
// Each frame is a couple of header bytes (what kind of frame, how long)
// followed by the data. Frames from the browser are "masked": every byte is
// XOR-ed with a 4-byte key, which we undo.
//
// This handles what our game needs: text messages, ping/pong and closing.
// The full rules are in RFC 6455 if you're curious.

import crypto from "node:crypto";
import { EventEmitter } from "node:events";

// A fixed string from the WebSocket standard, used to prove to the browser
// that this server really speaks WebSocket.
const MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_MESSAGE = 64 * 1024; // our messages are small; refuse anything huge

const OP = { continuation: 0x0, text: 0x1, binary: 0x2, close: 0x8, ping: 0x9, pong: 0xa };

// Turn an HTTP "upgrade" request into a WebSocket connection, or null.
export function acceptWebSocket(req, socket) {
  const key = req.headers["sec-websocket-key"];
  if (String(req.headers.upgrade).toLowerCase() !== "websocket" || !key) {
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    return null;
  }
  const accept = crypto.createHash("sha1").update(key + MAGIC).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
    "Upgrade: websocket\r\n" +
    "Connection: Upgrade\r\n" +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  return new WebSocketConnection(socket);
}

// Events: "message" (text), "close".
class WebSocketConnection extends EventEmitter {
  constructor(socket) {
    super();
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.fragments = []; // pieces of a message split over several frames
    this.open = true;
    socket.setNoDelay(true); // send small messages straight away
    socket.on("data", (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.readFrames();
    });
    socket.on("close", () => this.closed());
    socket.on("error", () => this.closed());
  }

  send(text) {
    if (!this.open) return;
    this.writeFrame(OP.text, Buffer.from(text, "utf8"));
  }

  close(code = 1000) {
    if (!this.open) return;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code);
    this.writeFrame(OP.close, payload);
    this.socket.end();
    this.closed();
  }

  // --- Behind the scenes -------------------------------------------------------

  closed() {
    if (!this.open) return;
    this.open = false;
    this.emit("close");
  }

  // Server-to-browser frames are not masked. Header: FIN bit + opcode, then
  // the length in 1, 3 or 9 bytes depending on how big it is.
  writeFrame(opcode, payload) {
    let header;
    if (payload.length < 126) {
      header = Buffer.from([0x80 | opcode, payload.length]);
    } else if (payload.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(payload.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(payload.length), 2);
    }
    this.socket.write(Buffer.concat([header, payload]));
  }

  // Read as many complete frames as have arrived. TCP can split or join our
  // frames any way it likes, so we keep leftovers in this.buffer.
  readFrames() {
    while (this.open) {
      const buf = this.buffer;
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let length = buf[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (buf.length < 4) return;
        length = buf.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (buf.length < 10) return;
        const big = buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) return this.close(1009);
        length = Number(big);
        offset = 10;
      }
      if (length > MAX_MESSAGE) return this.close(1009); // too big
      if (!masked) return this.close(1002); // browsers must mask
      if (buf.length < offset + 4 + length) return; // wait for the rest

      const mask = buf.subarray(offset, offset + 4);
      offset += 4;
      const payload = Buffer.from(buf.subarray(offset, offset + length));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      this.buffer = buf.subarray(offset + length);

      this.handleFrame(fin, opcode, payload);
    }
  }

  handleFrame(fin, opcode, payload) {
    if (opcode === OP.ping) return this.writeFrame(OP.pong, payload);
    if (opcode === OP.pong) return;
    if (opcode === OP.close) return this.close();
    if (opcode === OP.binary) return; // we only use text

    if (opcode === OP.text || opcode === OP.continuation) {
      this.fragments.push(payload);
      const size = this.fragments.reduce((n, f) => n + f.length, 0);
      if (size > MAX_MESSAGE) return this.close(1009);
      if (fin) {
        const text = Buffer.concat(this.fragments).toString("utf8");
        this.fragments = [];
        this.emit("message", text);
      }
    }
  }
}
