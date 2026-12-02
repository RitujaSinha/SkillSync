import assert from "node:assert/strict";
import test from "node:test";
import {
    calculateDeadlineInfo,
    DUE_SOON_DAYS,
    MILLISECONDS_PER_DAY
} from "./deadline.utils.js";

const now = new Date("2026-12-02T10:00:00.000Z");

function deadlineAfter(milliseconds) {
    return new Date(now.getTime() + milliseconds);
}

test("classifies future deadlines and the exact due-soon boundary", () => {
    const future = calculateDeadlineInfo(
        deadlineAfter(8 * MILLISECONDS_PER_DAY),
        "IN_PROGRESS",
        now
    );
    const exactlyDueSoon = calculateDeadlineInfo(
        deadlineAfter(DUE_SOON_DAYS * MILLISECONDS_PER_DAY),
        "PLANNING",
        now
    );

    assert.equal(future.remainingDays, 8);
    assert.equal(future.isOverdue, false);
    assert.equal(future.deadlineStatus, "ON_TRACK");
    assert.equal(exactlyDueSoon.remainingDays, DUE_SOON_DAYS);
    assert.equal(exactlyDueSoon.deadlineStatus, "DUE_SOON");
});

test("classifies seven days plus one millisecond as on track", () => {
    const result = calculateDeadlineInfo(
        deadlineAfter(DUE_SOON_DAYS * MILLISECONDS_PER_DAY + 1),
        "IN_PROGRESS",
        now
    );

    assert.equal(result.remainingDays, DUE_SOON_DAYS + 1);
    assert.equal(result.deadlineStatus, "ON_TRACK");
});

test("treats the exact deadline instant as due soon but not overdue", () => {
    const result = calculateDeadlineInfo(now, "IN_PROGRESS", now);

    assert.equal(result.remainingDays, 0);
    assert.equal(result.isOverdue, false);
    assert.equal(result.deadlineStatus, "DUE_SOON");
});

test("uses signed rounding and exact timestamps for overdue deadlines", () => {
    const oneMillisecondPast = calculateDeadlineInfo(
        deadlineAfter(-1),
        "IN_PROGRESS",
        now
    );
    const partialDayPast = calculateDeadlineInfo(
        deadlineAfter(-23 * 60 * 60 * 1000),
        "IN_PROGRESS",
        now
    );

    assert.equal(oneMillisecondPast.remainingDays, -1);
    assert.equal(oneMillisecondPast.isOverdue, true);
    assert.equal(oneMillisecondPast.deadlineStatus, "OVERDUE");
    assert.equal(partialDayPast.remainingDays, -1);
    assert.equal(partialDayPast.isOverdue, true);
});

test("classifies completed projects before considering past or future deadlines", () => {
    const past = calculateDeadlineInfo(deadlineAfter(-1), "COMPLETED", now);
    const future = calculateDeadlineInfo(deadlineAfter(MILLISECONDS_PER_DAY), "COMPLETED", now);

    assert.equal(past.deadlineStatus, "COMPLETED");
    assert.equal(past.isOverdue, false);
    assert.equal(future.deadlineStatus, "COMPLETED");
    assert.equal(future.isOverdue, false);
});

test("rejects invalid Date objects for deadlines and evaluation clocks", () => {
    assert.throws(
        () => calculateDeadlineInfo(new Date(Number.NaN), "IN_PROGRESS", now),
        TypeError
    );
    assert.throws(
        () => calculateDeadlineInfo(now, "IN_PROGRESS", new Date(Number.NaN)),
        TypeError
    );
    assert.throws(
        () => calculateDeadlineInfo("2026-12-02T10:00:00Z", "IN_PROGRESS", now),
        TypeError
    );
});

test("treats equivalent timezone-offset timestamps as the same instant", () => {
    const offsetDeadline = new Date("2026-12-03T12:00:00+02:00");
    const utcDeadline = new Date("2026-12-03T10:00:00.000Z");

    assert.deepEqual(
        calculateDeadlineInfo(offsetDeadline, "IN_PROGRESS", now),
        calculateDeadlineInfo(utcDeadline, "IN_PROGRESS", now)
    );
});

test("uses the injected clock for deterministic evaluation", () => {
    const evaluatedAt = new Date("2026-12-02T09:00:00.000Z");
    const deadline = new Date("2026-12-02T10:00:00.000Z");
    const result = calculateDeadlineInfo(deadline, "IN_PROGRESS", evaluatedAt);

    assert.equal(result.deadline, deadline);
    assert.equal(result.evaluatedAt, evaluatedAt);
    assert.equal(result.remainingDays, 1);
    assert.equal(result.deadlineStatus, "DUE_SOON");
});
