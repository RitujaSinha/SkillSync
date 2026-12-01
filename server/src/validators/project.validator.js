import { z } from "zod";

const isoDateTime = z.iso.datetime({ offset: true })
    .transform((value) => new Date(value))
    .refine((value) => Number.isFinite(value.getTime()), {
        message: "Must be a valid ISO date-time."
    });

export const createProjectSchema = z.object({
    title: z.string()
        .trim()
        .min(1, "Title must not be blank.")
        .max(150, "Title must be at most 150 characters."),
    description: z.string()
        .trim()
        .min(1, "Description must not be blank."),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"])
        .default("MEDIUM"),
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

const positiveIntegerQuery = z.string()
    .regex(/^\d+$/, "Must be a positive whole number.")
    .transform(Number)
    .pipe(z.number().int().min(1).safe());

export const projectListQuerySchema = z.object({
    page: positiveIntegerQuery.optional().transform((value) => value ?? 1),
    limit: positiveIntegerQuery.optional()
        .transform((value) => value ?? 10)
        .pipe(z.number().max(100, "Limit must be at most 100."))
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

export const projectIdParamsSchema = z.object({
    id: z.uuid()
}).strict();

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

export const createProjectSkillSchema = z.object({
    skillId: z.uuid(),
    minProficiency: z.enum([
        "BEGINNER",
        "INTERMEDIATE",
        "ADVANCED",
        "EXPERT"
    ]).default("INTERMEDIATE"),
    requiredCount: z.number()
        .int()
        .min(1)
        .max(2_147_483_647)
        .default(1)
}).strict();
