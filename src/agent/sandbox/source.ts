import { SANDBOX_LIMITS } from './limits'
import { SANDBOX_PATH } from './paths'

// Keep the bootstrap trusted by passing generated code only through messages.
const workerSource = String.raw`
(() => {
  const send = self.postMessage.bind(self);
  const parse = JSON.parse.bind(JSON);
  const stringify = JSON.stringify.bind(JSON);
  const create = Object.create.bind(Object);
  const defineProperty = Object.defineProperty.bind(Object);
  const getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor.bind(Object);
  const getPrototypeOf = Object.getPrototypeOf.bind(Object);
  const hasOwn = Object.hasOwn.bind(Object);
  const objectPrototype = Object.prototype;
  const call = Function.prototype.call;
  const slice = call.bind(String.prototype.slice);
  const SafeError = Error;
  const SafeString = String;
  const SafeProxy = Proxy;
  const isError = typeof SafeError.isError === 'function' ? SafeError.isError.bind(SafeError) : null;
  const errorToString = call.bind(SafeError.prototype.toString);
  const internalErrors = new WeakMap();
  const weakMapGet = call.bind(WeakMap.prototype.get);
  const weakMapSet = call.bind(WeakMap.prototype.set);
  const errorProtoNames = new Map([
    [SafeError.prototype, 'Error'],
    [TypeError.prototype, 'TypeError'],
    [SyntaxError.prototype, 'SyntaxError'],
    [ReferenceError.prototype, 'ReferenceError'],
    [RangeError.prototype, 'RangeError'],
    [URIError.prototype, 'URIError'],
    [EvalError.prototype, 'EvalError'],
  ]);
  if (typeof AggregateError === 'function' && AggregateError.prototype) {
    errorProtoNames.set(AggregateError.prototype, 'AggregateError');
  }
  const mapGet = call.bind(Map.prototype.get);
  const getGetter = (proto, name) => {
    if (!proto) return null;
    const desc = getOwnPropertyDescriptor(proto, name);
    return desc && typeof desc.get === 'function' ? call.bind(desc.get) : null;
  };
  const getDomExceptionName =
    typeof DOMException === 'function' ? getGetter(DOMException.prototype, 'name') : null;
  const getDomExceptionMessage =
    typeof DOMException === 'function' ? getGetter(DOMException.prototype, 'message') : null;
  const getRejectionReason =
    typeof PromiseRejectionEvent === 'function'
      ? getGetter(PromiseRejectionEvent.prototype, 'reason')
      : null;
  const getViolationDisposition =
    typeof SecurityPolicyViolationEvent === 'function'
      ? getGetter(SecurityPolicyViolationEvent.prototype, 'disposition')
      : null;
  const AsyncFunction = getPrototypeOf(async function() {}).constructor;
  const addEventListener = self.addEventListener.bind(self);
  const preventDefault =
    typeof Event !== 'undefined' && Event.prototype && typeof Event.prototype.preventDefault === 'function'
      ? call.bind(Event.prototype.preventDefault)
      : null;

  const FALLBACK_FAILED = '{"type":"failed","error":"代码执行出错"}';
  let settled = false;

  const createInternalError = (message) => {
    const error = new SafeError(message);
    weakMapSet(internalErrors, error, message);
    return error;
  };

  const formatErrorParts = (name, message, fallback) => {
    if (name && message) return name + ': ' + message;
    return message || name || fallback;
  };

  const readOwnStringProp = (target, key) => {
    const desc = getOwnPropertyDescriptor(target, key);
    return desc && hasOwn(desc, 'value') && typeof desc.value === 'string' ? desc.value : null;
  };

  // Coercion hooks, getters and proxy traps can stall error reporting.
  const toSafeText = (value, fallback) => {
    if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
      try {
        const text = SafeString(value);
        return typeof text === 'string' && text ? text : fallback;
      } catch {
        return fallback;
      }
    }
    try {
      const internal = weakMapGet(internalErrors, value);
      if (typeof internal === 'string' && internal) return internal;
    } catch {}
    if (getDomExceptionName && getDomExceptionMessage) {
      try {
        const name = getDomExceptionName(value);
        const message = getDomExceptionMessage(value);
        if (typeof name === 'string' && typeof message === 'string') {
          return formatErrorParts(name, message, fallback);
        }
      } catch {}
    }
    if (isError) {
      try {
        if (isError(value)) {
          const ownName = readOwnStringProp(value, 'name');
          const name =
            ownName !== null ? ownName : mapGet(errorProtoNames, getPrototypeOf(value)) ?? 'Error';
          const message = readOwnStringProp(value, 'message') ?? '';
          return formatErrorParts(name, message, fallback);
        }
      } catch {}
    }
    return fallback;
  };

  const emitFailed = (error) => {
    if (settled) return;
    settled = true;
    try {
      const msg = create(null);
      msg.type = 'failed';
      msg.error = slice(toSafeText(error, '代码执行出错'), 0, ${SANDBOX_LIMITS.errorLength});
      const encoded = stringify(msg);
      if (typeof encoded === 'string' && encoded.length <= ${SANDBOX_LIMITS.responseLength}) {
        send(encoded);
        return;
      }
    } catch {}
    try {
      send(FALLBACK_FAILED);
    } catch {}
  };

  const emitDone = (result) => {
    if (settled) return;
    let text;
    try {
      text = SafeString(result);
    } catch {
      emitFailed('返回结果无法转换为字符串');
      return;
    }
    if (text.length > ${SANDBOX_LIMITS.resultLength}) {
      emitFailed('返回结果超过 ${SANDBOX_LIMITS.resultLength} 字符');
      return;
    }
    settled = true;
    try {
      const msg = create(null);
      msg.type = 'done';
      msg.value = text;
      const encoded = stringify(msg);
      if (typeof encoded !== 'string' || encoded.length > ${SANDBOX_LIMITS.responseLength}) {
        settled = false;
        emitFailed('消息或结果超过 ${SANDBOX_LIMITS.responseLength / 1024} Ki 字符');
        return;
      }
      send(encoded);
    } catch {
      settled = false;
      emitFailed('返回结果无法序列化');
    }
  };

  const lockProperty = (target, name, descriptor) => {
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) return;
    let current = target;
    while (current && current !== objectPrototype) {
      try {
        const desc = getOwnPropertyDescriptor(current, name);
        if (current === target ? !desc || desc.configurable : Boolean(desc && desc.configurable)) {
          defineProperty(current, name, descriptor);
        } else if (desc && desc.writable && 'value' in descriptor) {
          defineProperty(current, name, { value: descriptor.value, writable: false });
        }
      } catch {}
      try {
        current = getPrototypeOf(current);
      } catch {
        break;
      }
    }
  };

  const createBlockedCallable = (message) =>
    function () {
      throw createInternalError(message);
    };

  const createBlockedObject = (message) => {
    const fail = () => {
      throw createInternalError(message);
    };
    const traps = create(null);
    traps.get = fail;
    traps.set = fail;
    traps.has = fail;
    traps.deleteProperty = fail;
    traps.ownKeys = fail;
    traps.getOwnPropertyDescriptor = fail;
    traps.defineProperty = fail;
    traps.getPrototypeOf = fail;
    traps.setPrototypeOf = fail;
    traps.isExtensible = fail;
    traps.preventExtensions = fail;
    traps.apply = fail;
    traps.construct = fail;
    return new SafeProxy(create(null), traps);
  };

  const blockCallable = (target, names, message) => {
    const descriptor = {
      value: createBlockedCallable(message),
      writable: false,
      configurable: false,
    };
    for (const name of names) lockProperty(target, name, descriptor);
  };

  const blockObject = (target, names, message) => {
    const descriptor = {
      value: createBlockedObject(message),
      writable: false,
      configurable: false,
    };
    for (const name of names) lockProperty(target, name, descriptor);
  };

  addEventListener('securitypolicyviolation', (event) => {
    if (getViolationDisposition && event) {
      try {
        if (getViolationDisposition(event) === 'report') return;
      } catch {}
    }
    emitFailed('执行环境安全策略阻止了网络或远程脚本加载，当前环境仅允许离线纯计算');
  });

  addEventListener('unhandledrejection', (event) => {
    if (preventDefault && event) {
      try {
        preventDefault(event);
      } catch {}
    }
    let reason = '代码存在未处理的异步拒绝';
    if (getRejectionReason && event) {
      try {
        const value = getRejectionReason(event);
        if (value !== undefined) reason = value;
      } catch {}
    }
    emitFailed(reason);
  });

  blockCallable(
    self,
    ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'importScripts'],
    '运行环境禁止联网及加载远程脚本，仅允许离线纯计算',
  );
  blockCallable(self, ['Worker', 'SharedWorker'], '运行环境禁止创建子线程');
  blockCallable(self, ['BroadcastChannel'], '运行环境禁止跨上下文通信');
  blockCallable(self, ['Notification'], '运行环境禁止调用系统通知');
  blockCallable(self, ['postMessage'], '运行环境禁止直接调用 postMessage，请通过 return 返回结果');
  blockCallable(self, ['close'], '运行环境禁止手动终止执行线程');
  blockObject(self, ['indexedDB', 'caches'], '运行环境禁止读写本地存储');
  if (typeof self.navigator === 'object' && self.navigator !== null) {
    blockObject(self.navigator, ['storage', 'locks'], '运行环境禁止读写本地存储');
  }

  let started = false;
  self.onmessage = async ({ data }) => {
    if (started) return;
    started = true;
    self.onmessage = null;
    let message;
    try {
      if (typeof data !== 'string' || data.length > ${SANDBOX_LIMITS.requestLength}) throw createInternalError('执行环境消息格式或长度不正确');
      message = parse(data);
      if (!message || typeof message !== 'object' || Array.isArray(message)) throw createInternalError('执行环境消息格式不正确');
      if (message.type !== 'start') throw createInternalError('执行环境消息类型不正确');
      if (typeof message.code !== 'string' || message.code.length > ${SANDBOX_LIMITS.codeLength}) throw createInternalError('执行环境代码格式或长度不正确');
    } catch (error) {
      emitFailed(error);
      return;
    }
    // Syntax errors are safe to format before any user code runs.
    let run;
    try {
      run = new AsyncFunction('data','vars',message.code);
    } catch (error) {
      let text = '代码执行出错';
      try {
        const formatted = errorToString(error);
        if (typeof formatted === 'string' && formatted) text = formatted;
      } catch {}
      emitFailed(text);
      return;
    }
    try {
      const result = await run(message.data,message.vars);
      emitDone(result);
    } catch (error) {
      emitFailed(error);
    }
  };
})();
`

export function sandboxBridge(): string {
  // The blob worker inherits the CSP and opaque origin of the sandboxed frame.
  return `
    (() => {
      if (window.origin !== 'null' || parent === window) return;
      const channel = new MessageChannel();
      const port = channel.port1;
      parent.postMessage(${JSON.stringify(SANDBOX_PATH)}, new URL(location.href).origin, [channel.port2]);
      let worker, count = 0;
      const stop = () => { if (worker) worker.terminate(); port.close(); };
      try {
        const url = URL.createObjectURL(new Blob([${JSON.stringify(workerSource).replaceAll('<', '\\u003c')}], { type: 'text/javascript' }));
        try {
          worker = new Worker(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        port.onmessage = ({ data }) => {
          if (data === 'stop') { stop(); return; }
          if (typeof data !== 'string' || data.length > ${SANDBOX_LIMITS.requestLength}) { stop(); return; }
          worker.postMessage(data);
        };
        worker.onmessage = ({ data }) => {
          if (++count > ${SANDBOX_LIMITS.responseCount} || typeof data !== 'string' || data.length > ${SANDBOX_LIMITS.responseLength}) {
            port.postMessage(JSON.stringify({ type: 'failed', error: '执行环境消息超过限制' }));
            stop(); return;
          }
          port.postMessage(data);
        };
        worker.onerror = () => { port.postMessage(JSON.stringify({ type: 'failed', error: '隔离执行环境错误' })); stop(); };
        port.postMessage(JSON.stringify({ type: 'ready' }));
      } catch (_) { port.postMessage(JSON.stringify({ type: 'failed', error: '浏览器无法建立隔离 Worker' })); stop(); }
    })();`
}
