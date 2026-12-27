import assert from 'node:assert/strict';
import test from 'node:test';

import {
  hasSeenTutorial,
  markTutorialSeen,
  resetTutorial,
  saveTutorialStep,
  savedTutorialStep,
  tutorialSteps,
} from './tutorial.ts';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test('the tutorial is remembered per user', () => {
  const storage = memoryStorage();
  assert.equal(hasSeenTutorial(storage, 'user-a'), false);
  markTutorialSeen(storage, 'user-a');
  assert.equal(hasSeenTutorial(storage, 'user-a'), true);
  assert.equal(hasSeenTutorial(storage, 'user-b'), false);
});

test('replaying from settings shows the tutorial again for that user only', () => {
  const storage = memoryStorage();
  markTutorialSeen(storage, 'user-a');
  markTutorialSeen(storage, 'user-b');
  resetTutorial(storage, 'user-a');
  assert.equal(hasSeenTutorial(storage, 'user-a'), false);
  assert.equal(hasSeenTutorial(storage, 'user-b'), true);
});

test('the friends page has its own tutorial, brought back by the same reset', () => {
  const storage = memoryStorage();
  markTutorialSeen(storage, 'user-a');
  assert.equal(hasSeenTutorial(storage, 'user-a', 'friends'), false);
  markTutorialSeen(storage, 'user-a', 'friends');
  assert.equal(hasSeenTutorial(storage, 'user-a', 'friends'), true);
  resetTutorial(storage, 'user-a');
  assert.equal(hasSeenTutorial(storage, 'user-a'), false);
  assert.equal(hasSeenTutorial(storage, 'user-a', 'friends'), false);
});

test('blocked storage shows the tutorial instead of failing', () => {
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.doesNotThrow(() => markTutorialSeen(blocked, 'user-a'));
  assert.equal(hasSeenTutorial(blocked, 'user-a'), false);
});

test('the character points at a missing record and waits for actions', () => {
  const steps = tutorialSteps({
    target: 4,
    firstTodo: { key: 'caffeine', title: '카페인' },
  });
  assert.deepEqual(
    steps.map((step) => step.waitFor),
    [null, 'rotate', null, null, 'select', null],
  );
  const pointing = steps.find((step) => step.focus);
  assert.equal(pointing?.focus, 'caffeine');
  assert.match(pointing.text, /카페인/);
  assert.match(steps[3].text, /4개/);
});

test('with every record done the character points at nothing', () => {
  const steps = tutorialSteps({ target: 2, firstTodo: null });
  assert.ok(steps.every((step) => step.focus === null));
});

test('leaving mid-tutorial resumes at the saved step without counting as seen', () => {
  const storage = memoryStorage();
  assert.equal(savedTutorialStep(storage, 'user-a'), 0);
  saveTutorialStep(storage, 'user-a', 3);
  assert.equal(savedTutorialStep(storage, 'user-a'), 3);
  assert.equal(hasSeenTutorial(storage, 'user-a'), false);
  assert.equal(savedTutorialStep(storage, 'user-b'), 0);
  markTutorialSeen(storage, 'user-a');
  assert.equal(savedTutorialStep(storage, 'user-a'), 0);
  saveTutorialStep(storage, 'user-b', 2);
  resetTutorial(storage, 'user-b');
  assert.equal(savedTutorialStep(storage, 'user-b'), 0);
});

test('a broken saved step starts from the beginning', () => {
  const storage = memoryStorage();
  storage.setItem('commit-health:room-tutorial:user-a', 'step:abc');
  assert.equal(savedTutorialStep(storage, 'user-a'), 0);
  storage.setItem('commit-health:room-tutorial:user-a', 'step:-2');
  assert.equal(savedTutorialStep(storage, 'user-a'), 0);
});
