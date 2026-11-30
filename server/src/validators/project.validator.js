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
