import { test } from "node:test";
import assert from "node:assert/strict";
import { makeCounter, memoize } from "../src/closures.js";
import { TaskQueue } from "../src/task-queue.js";

test("makeCounter keeps private state", () => {
  const c = makeCounter();
  assert.equal(c.value, 0);
  assert.equal(c.inc(), 1);
  assert.equal(c.inc(), 2);
  assert.equal(c.dec(), 1);
  assert.equal(c.value, 1);
});

test("makeCounter instances are isolated", () => {
  const a = makeCounter(10);
  const b = makeCounter();
  a.inc();
  assert.equal(a.value, 11);
  assert.equal(b.value, 0);
  assert.equal(a.value, 11);
});

test("memoize caches results and calls fn once", () => {
  let calls = 0;
  const square = memoize((n) => {
    calls++;
    return n * n;
  });
  assert.equal(square(4), 16);
  assert.equal(square(4), 16);
  assert.equal(square(5), 25);
  assert.equal(calls, 2);
});

test("TaskQueue runs tasks in order and clears size", async () => {
  const q = new TaskQueue("demo");
  const order = [];
  q.push(async () => {
    order.push("a");
    return 1;
  })
    .push(async () => {
      order.push("b");
      return 2;
    })
    .push(async () => {
      order.push("c");
      return 3;
    });

  assert.equal(q.size, 3);
  const results = await q.runAll();
  assert.deepEqual(results, [1, 2, 3]);
  assert.deepEqual(order, ["a", "b", "c"]);
  assert.equal(q.size, 0);
});

test("TaskQueue.created counts instances", async () => {
  const before = TaskQueue.created;
  new TaskQueue("x");
  new TaskQueue("y");
  assert.equal(TaskQueue.created, before + 2);
});
