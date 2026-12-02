/**
 * Immutable SkillSync business-importance weights; keeping one canonical mapping prevents
 * callers from drifting values and avoids storing a derivable weight redundantly in the database.
 * These weights are not a complete resource-allocation score.
 */
export const PRIORITY_WEIGHTS = Object.freeze({
    LOW: 1,
    MEDIUM: 2,
    HIGH: 3,
    CRITICAL: 4
});

/** Returns the explicit SkillSync business-importance weight for a recognized priority. */
export function getPriorityWeight(priority) {
    if (
        typeof priority !== "string"
        || !Object.prototype.hasOwnProperty.call(PRIORITY_WEIGHTS, priority)
    ) {
        throw new TypeError("Unsupported project priority.");
    }

    return PRIORITY_WEIGHTS[priority];
}
