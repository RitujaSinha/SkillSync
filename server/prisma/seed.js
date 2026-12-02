import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
const prisma = new PrismaClient();
async function main() {
  console.log("Seeding SkillSync database...");

  const defaultPasswordHash = await argon2.hash("Password@123");

  // 1. Seed Master Skills
  const skillsData = [
    { name: "React.js", category: "Frontend" },
    { name: "Node.js", category: "Backend" },
    { name: "PostgreSQL", category: "Database" },
    { name: "System Design", category: "Architecture" },
    { name: "TypeScript", category: "Language" },
    { name: "Docker", category: "DevOps" },
  ];

  const skills = {};
  for (const s of skillsData) {
    skills[s.name] = await prisma.skill.upsert({
      where: { name: s.name },
      update: {},
      create: s,
    });
  }

  // 2. Seed Users + Employee Profiles (All roles have Employee profiles)
  const usersData = [
    {
      email: "admin@skillsync.com",
      role: "ADMIN",
      fullName: "System Administrator",
      designation: "Platform Admin",
      department: "IT Operations",
      totalExperience: 6.0,
      assignedSkills: [
        { skillName: "System Design", proficiency: "EXPERT", years: 5.0 },
      ],
    },
    {
      email: "manager@skillsync.com",
      role: "MANAGER",
      fullName: "Rituja Sinha",
      designation: "Engineering Manager",
      department: "Engineering",
      totalExperience: 5.5,
      assignedSkills: [
        { skillName: "System Design", proficiency: "ADVANCED", years: 4.0 },
        { skillName: "Node.js", proficiency: "ADVANCED", years: 4.5 },
      ],
    },
    {
      email: "yusra@skillsync.com",
      role: "EMPLOYEE",
      fullName: "Yusra Khan",
      designation: "Backend & Security Engineer",
      department: "Engineering",
      totalExperience: 3.0,
      assignedSkills: [
        { skillName: "Node.js", proficiency: "EXPERT", years: 3.0 },
        { skillName: "PostgreSQL", proficiency: "ADVANCED", years: 2.5 },
      ],
    },
    {
      email: "komal@skillsync.com",
      role: "EMPLOYEE",
      fullName: "Komal Kushwaha",
      designation: "Full-Stack Developer",
      department: "Engineering",
      totalExperience: 2.5,
      assignedSkills: [
        { skillName: "React.js", proficiency: "EXPERT", years: 2.5 },
        { skillName: "TypeScript", proficiency: "ADVANCED", years: 2.0 },
      ],
    },
    {
      email: "shivani@skillsync.com",
      role: "EMPLOYEE",
      fullName: "Shivani Kumari",
      designation: "Systems & Backend Developer",
      department: "Engineering",
      totalExperience: 2.5,
      assignedSkills: [
        { skillName: "Node.js", proficiency: "ADVANCED", years: 2.5 },
        { skillName: "Docker", proficiency: "INTERMEDIATE", years: 1.5 },
      ],
    },
  ];

  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash: defaultPasswordHash,
        role: u.role,
        employee: {
          create: {
            fullName: u.fullName,
            designation: u.designation,
            department: u.department,
            totalExperience: u.totalExperience,
            skills: {
              create: u.assignedSkills.map((as) => ({
                skillId: skills[as.skillName].id,
                proficiency: as.proficiency,
                yearsOfExperience: as.years,
              })),
            },
          },
        },
      },
    });
    console.log(`Seeded user: ${user.email} (${user.role})`);
  }

  console.log("Seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
