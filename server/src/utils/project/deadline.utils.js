export const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
export const DUE_SOON_DAYS = 7;

function assertValidDate(value, fieldName) {
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
        throw new TypeError(`${fieldName} must be a valid Date.`);
    }
}

/**
 * Calculates derived SkillSync deadline information from JavaScript timestamps.
 * ISO offsets are normalized to the same epoch-millisecond timeline before this function is called.
 * Injecting now makes classification deterministic in tests; remainingDays counts rounded 24-hour
 * periods, not calendar days or working days. No derived deadline values are persisted.
 */
export function calculateDeadlineInfo(deadline, status, now = new Date()) {
    assertValidDate(deadline, "deadline");
    assertValidDate(now, "now");

    const remainingMilliseconds = deadline.getTime() - now.getTime();
    // Ceil future partial days, but floor overdue partial days so neither side rounds toward zero.
    const remainingDays = remainingMilliseconds >= 0
        ? Math.ceil(remainingMilliseconds / MILLISECONDS_PER_DAY)
        : Math.floor(remainingMilliseconds / MILLISECONDS_PER_DAY);
    const isCompleted = status === "COMPLETED";
    // Overdue status depends on the exact instant, not the rounded remaining-day value.
    const isOverdue = !isCompleted && remainingMilliseconds < 0;
    let deadlineStatus;

    // Completion takes precedence so a completed project is not reported as actively overdue.
    if (isCompleted) {
        deadlineStatus = "COMPLETED";
    } else if (isOverdue) {
        deadlineStatus = "OVERDUE";
    } else if (remainingMilliseconds <= DUE_SOON_DAYS * MILLISECONDS_PER_DAY) {
        deadlineStatus = "DUE_SOON";
    } else {
        deadlineStatus = "ON_TRACK";
    }

    return {
        deadline,
        evaluatedAt: now,
        remainingDays,
        isOverdue,
        deadlineStatus
    };
}
