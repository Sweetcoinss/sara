/* ================= عميل الشبكة (WebSocket) ================= */
export class Network {
  constructor() {
    this.ws = null;
    this.id = null;
    this.handlers = {};
  }

  connect(url, name) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(url);
      } catch (e) {
        reject(e);
        return;
      }
      this.ws = ws;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch {}
          reject(new Error('timeout'));
        }
      }, 5000);

      ws.onopen = () => {
        clearTimeout(timer);
        ws.send(JSON.stringify({ type: 'hello', name }));
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('error'));
        }
      };
      ws.onclose = () => this.emit('close', {});
      ws.onmessage = (e) => {
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'welcome') this.id = msg.id;
        this.emit(msg.type, msg);
      };
    });
  }

  on(type, fn) {
    (this.handlers[type] = this.handlers[type] || []).push(fn);
  }

  emit(type, msg) {
    (this.handlers[type] || []).forEach((fn) => fn(msg));
  }

  sendState(data) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ type: 'state', data }));
    }
  }

  sendChat(text) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ type: 'chat', text }));
    }
  }

  close() {
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
  }
}

/* ================= فحص حالة السيرفر ================= */
export async function checkServer(statusUrl, timeoutMs = 2500) {
  if (!statusUrl) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(statusUrl, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
