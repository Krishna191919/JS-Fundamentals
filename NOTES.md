# NOTES.md — Assignment 1.1: Advanced JavaScript

Environment: Node.js v24.15.0, `"type": "module"` (ESM), no bundler.

## Part C — Event-loop ordering lab

### Predicted order (written before running)

```
1 sync start
2 sync inside async fn (before first await)
2b sync end
3 nextTick
4 microtask: promise.then
5 microtask: queueMicrotask
5b microtask: after await
6 macrotask: setTimeout 0     <-- or 7 first; order not guaranteed from the main module
7 macrotask: setImmediate
```

Reasoning: sync code runs first (1, 2, 2b). `process.nextTick` is documented to drain before promise microtasks, so 3 before 4/5. `await null` resumes as a promise continuation queued after the already-queued 4 and 5, so 5b is last of the microtasks. Then the timers/check phases run: `setTimeout(0)` and `setImmediate` are both macrotasks whose relative order from the main module depends on timing.

### Actual output (`node src/event-loop.js`)

```
1 sync start
2 sync inside async fn (before first await)
2b sync end
4 microtask: promise.then
5 microtask: queueMicrotask
5b microtask: after await
3 nextTick
7 macrotask: setImmediate      <-- some runs emit `6` first
6 macrotask: setTimeout 0
```

A later run of the same command printed `6` before `7` — confirming that the pair is order-sensitive.

### Predicted vs actual — two surprises

1. **`process.nextTick` (3) ran *after* the promise microtasks, not before.**
   Same script written as CommonJS (`.cjs`) produces `3` before `4`, i.e. the textbook order.
   Why: in ESM the module body is executed by the loader as an *asynchronous evaluation job* — when
   the top-level code reaches its end we are already inside a promise continuation, so the nextTick
   queue for that operation only drains after the microtask queue is empty. In CJS the top-level
   script is its own operation, so its tick queue drains first.
   Extra check confirming the modern behavior (queued from inside a microtask):

   ```js
   Promise.resolve().then(() => { console.log('p1'); process.nextTick(() => console.log('nt')); });
   Promise.resolve().then(() => console.log('p2'));
   // actual: p1, p2, nt   (the tick queue drains only after the microtask queue empties)
   ```

   Both runs still agree on the invariant that matters: **all microtasks (4, 5, 5b) finish before any
   macrotask (6, 7)**.

2. **`setTimeout(0)` vs `setImmediate`** — separate runs of the same command produced both `7, 6`
   and `6, 7`: the order *can vary* from the main module. Reason: when Node starts, the entry point runs in its own phase; by the time the
   script finishes and the loop reaches the timers phase, whether the 0ms timer has actually expired
   depends on how long process startup took. Inside an I/O callback the order is deterministic:
   `setImmediate` (check phase) always fires before a `setTimeout(0)`.

### Starvation demo (`node src/starvation.js`)

```
microtasks done
timer never fires while microtasks recurse
```

The recursive `queueMicrotask(spin)` loop keeps the microtask queue non-empty, so the event loop
never leaves the microtask drain step to reach the timers phase. The `setTimeout(0)` callback is only
allowed to run once the microtask queue finally empties (100 001 iterations later) — microtasks are
"run to completion" every single time, which is why a runaway microtask loop blocks timers, I/O and
rendering.

## Short answers

**1. Two differences between CommonJS and ES Modules**

- Loading/syntax: CJS uses `require()` / `module.exports` and resolves modules *synchronously at
  runtime*; ESM uses static `import` / `export`, so the module graph is analysed before execution
  (enabling tree-shaking) and loading is async-capable — including top-level `await`, which CJS has
  no way to express.
- Context: CJS code gets `__dirname` and `__filename` built in and is enabled by default for `.js`
  files (unless `"type": "module"`); ESM does not have them and uses `import.meta.dirname` /
  `import.meta.filename` (Node 20.11+). Interoperating the other way needs `createRequire(import.meta.url)`.

**2. Why `await` does not block the thread**

`await` only suspends *that async function*. The function returns a pending Promise, its stack frame
is discarded, and the event loop is free to run other work; the continuation is queued as a
microtask that resumes the function when the awaited Promise settles. One thread keeps switching
between jobs instead of sitting idle — blocking the thread would mean no rendering, no timers, no
other callbacks until the value arrived.

**3. Why microtasks run before `setTimeout(…, 0)`**

`setTimeout(fn, 0)` schedules a *macrotask*: the event loop must finish the current phase and move to
the timers phase of the next loop turn before the timer is eligible to fire (and 0 is clamped to ~1ms
anyway). Microtasks (`Promise.then`, `await` continuations, `queueMicrotask`) are drained completely
immediately after the current task finishes — before the loop advances to the next macrotask. So the
queue is emptied first, no matter how short the timer delay is.

## Run checklist

```
npm test            # 8 tests pass (3 async-utils + 5 closures/task-queue)
npm start           # start / add(2, 3) from CJS = 5 / done after 100ms
node src/event-loop.js
node src/starvation.js
```
