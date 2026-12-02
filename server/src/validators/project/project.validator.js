import { z } from "zod";

/** Converts offset-qualified SkillSync ISO timestamps into JavaScript Date instants and rejects invalid times. */
const isoDateTime = z.iso.datetime({ offset: true })
    .transform((value) => new Date(value))
    .refine((value) => Number.isFinite(value.getTime()), {
        message: "Must be a valid ISO date-time."
    });

const projectPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

/** Validates and normalizes the allowlisted fields accepted when creating a SkillSync project. */
export const createProjectSchema = z.object({
    title: z.string()
        .trim()
        .min(1, "Title must not be blank.")
        .max(150, "Title must be at most 150 characters."),
    description: z.string()
        .trim()
        .min(1, "Description must not be blank."),
    priority: projectPrioritySchema.default("MEDIUM"),
    startDate: isoDateTime,
    deadline: isoDateTime,
    managerId: z.uuid()
}).strict().refine(
    (project) => project.deadline >= project.startDate,
    {
        path: ["deadline"],
        message: "Deadline must not precede startDate."
    }
);

/** Parses positive integer pagination strings while rejecting fractional or unsafe values. */
const positiveIntegerQuery = z.string()
    .regex(/^\d+$/, "Must be a positive whole number.")
    .transform(Number)
    .pipe(z.number().int().min(1).safe());

/** Supplies listing defaults and prevents page/limit combinations from producing unsafe offsets. */
export const projectListQuerySchema = z.object({
    page: positiveIntegerQuery.optional().transform((value) => value ?? 1),
    limit: positiveIntegerQuery.optional()
        .transform((value) => value ?? 10)
        .pipe(z.number().max(100, "Limit must be at most 100.")),
    priority: projectPrioritySchema.optional(),
    sortBy: z.enum(["createdAt", "priority"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
}).strict().superRefine(({ page, limit }, context) => {
    const skip = (page - 1) * limit;

    if (!Number.isSafeInteger(skip)) {
        context.addIssue({
            code: "custom",
            path: ["page"],
            message: "The requested page offset is too large."
        });
    }
});

/** Validates the UUID path parameter shared by SkillSync project detail and write operations. */
export const projectIdParamsSchema = z.object({
    id: z.uuid()
}).strict();

/** Validates both SkillSync URL keys required to identify one project skill requirement. */
export const projectSkillParamsSchema = z.object({
    id: z.uuid(),
    skillId: z.uuid()
}).strict();

/** Trims and validates partial SkillSync project edits without allowing an empty update. */
export const updateProjectSchema = z.object({
    title: z.string()
        .trim()
        .min(1, "Title must not be blank.")
        .max(150, "Title must be at most 150 characters.")
        .optional(),
    description: z.string()
        .trim()
        .min(1, "Description must not be blank.")
        .optional()
}).partial().strict().refine(
    (project) => project.title !== undefined || project.description !== undefined,
    {
        message: "At least one updatable field is required."
    }
);

/**
 * Allows only one explicit SkillSync priority change; strict parsing prevents unrelated project edits.
 */
export const updateProjectPrioritySchema = z.object({
    priority: projectPrioritySchema
}).strict();

/**
 * Accepts an offset-qualified ISO timestamp and prevents deadline requests from changing other fields.
 */
export const updateProjectDeadlineSchema = z.object({
    deadline: isoDateTime
}).strict();

/** Shares SkillSync skill-requirement constraints without coupling PATCH to creation defaults. */
const projectSkillFields = {
    minProficiency: z.enum([
        "BEGINNER",
        "INTERMEDIATE",
        "ADVANCED",
        "EXPERT"
    ]),
    requiredCount: z.number()
        .int()
        .min(1)
        .max(2_147_483_647)
};

// Keep defaults out of this shared shape so SkillSync PATCH omissions remain unchanged in Zod 4.
/** Adds creation-only defaults for SkillSync's POST skill-requirement operation. */
export const createProjectSkillSchema = z.object({
    skillId: z.uuid(),
    minProficiency: projectSkillFields.minProficiency.default("INTERMEDIATE"),
    requiredCount: projectSkillFields.requiredCount.default(1)
}).strict();

/** Allows only explicit SkillSync requirement changes and rejects empty or unknown updates. */
export const updateProjectSkillSchema = z.object(projectSkillFields)
    .partial()
    .strict()
    .refine(
        (update) => update.minProficiency !== undefined
            || update.requiredCount !== undefined,
        { message: "At least one updatable field is required." }
    );
