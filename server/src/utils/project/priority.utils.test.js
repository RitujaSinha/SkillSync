import assert from "node:assert/strict";
import test from "node:test";
import {
    getPriorityWeight,
    PRIORITY_WEIGHTS
} from "./priority.utils.js";

test("maps each SkillSync project priority to its configured weight", () => {
    assert.equal(getPriorityWeight("LOW"), 1);
    assert.equal(getPriorityWeight("MEDIUM"), 2);
    assert.equal(getPriorityWeight("HIGH"), 3);
    assert.equal(getPriorityWeight("CRITICAL"), 4);
});

test("rejects unsupported and non-string project priorities", () => {
    for (const priority of ["URGENT", "", null, undefined, 1]) {
        assert.throws(
            () => getPriorityWeight(priority),
            TypeError,
            `expected ${String(priority)} to be rejected`
        );
    }
});

test("rejects inherited property names instead of treating them as priorities", () => {
    for (const priority of ["constructor", "toString", "__proto__"]) {
        assert.throws(
            () => getPriorityWeight(priority),
            TypeError,
            `expected inherited name ${priority} to be rejected`
        );
    }
});

test("keeps SkillSync priority weights immutable", () => {
    assert.equal(Object.isFrozen(PRIORITY_WEIGHTS), true);
    assert.throws(() => {
        PRIORITY_WEIGHTS.LOW = 99;
    }, TypeError);
    assert.equal(PRIORITY_WEIGHTS.LOW, 1);
});
