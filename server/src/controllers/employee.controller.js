import prisma from "../config/prisma.js";

// 1. GET ALL EMPLOYEES (With Search, Filtering & Pagination)
export const getEmployees = async (req, res) => {
  try {
    const {
      search,
      department,
      status,
      skill,
      page = 1,
      limit = 10,
    } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    // Build dynamic filter conditions
    const where = {};

    if (department) {
      where.department = { equals: department, mode: "insensitive" };
    }

    if (status) {
      where.status = status; // e.g., AVAILABLE, PARTIALLY_ALLOCATED, ON_LEAVE
    }

    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { designation: { contains: search, mode: "insensitive" } },
      ];
    }

    if (skill) {
      where.skills = {
        some: {
          skill: {
            name: { contains: skill, mode: "insensitive" },
          },
        },
      };
    }

    // Run count & paginated query together
    const [total, employees] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: { email: true, role: true, isActive: true },
          },
          skills: {
            include: { skill: true },
          },
        },
      }),
    ]);

    return res.status(200).json({
      data: employees,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error("Get employees error:", error);
    return res.status(500).json({ message: "Failed to fetch employees" });
  }
};

// 2. GET SINGLE EMPLOYEE BY ID
export const getEmployeeById = async (req, res) => {
  try {
    const { id } = req.params;

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        user: {
          select: { email: true, role: true, isActive: true },
        },
        skills: {
          include: { skill: true },
        },
        leaves: {
          orderBy: { startDate: "desc" },
        },
        allocations: {
          where: { isActive: true },
          include: {
            project: {
              select: { id: true, title: true, status: true, deadline: true },
            },
          },
        },
      },
    });

    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    return res.status(200).json({ data: employee });
  } catch (error) {
    console.error("Get employee by ID error:", error);
    return res
      .status(500)
      .json({ message: "Failed to fetch employee profile" });
  }
};

// 3. UPDATE EMPLOYEE PROFILE & AVAILABILITY
export const updateEmployee = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, designation, department, totalExperience, status } =
      req.body;

    // Allow ADMIN/MANAGER or the employee themselves to edit
    if (req.user.role === "EMPLOYEE" && req.user.employeeId !== id) {
      return res
        .status(403)
        .json({ message: "You can only update your own profile" });
    }

    const updatedEmployee = await prisma.employee.update({
      where: { id },
      data: {
        ...(fullName && { fullName }),
        ...(designation && { designation }),
        ...(department && { department }),
        ...(totalExperience !== undefined && {
          totalExperience: Number(totalExperience),
        }),
        ...(status && { status }),
      },
      include: {
        skills: { include: { skill: true } },
      },
    });

    return res.status(200).json({
      message: "Employee profile updated",
      data: updatedEmployee,
    });
  } catch (error) {
    console.error("Update employee error:", error);
    return res.status(500).json({ message: "Failed to update employee" });
  }
};

// 4. ADD OR UPDATE SKILL ON AN EMPLOYEE PROFILE
export const upsertEmployeeSkill = async (req, res) => {
  try {
    const { id } = req.params; // employeeId
    const { skillName, category, proficiency, yearsOfExperience } = req.body;

    if (req.user.role === "EMPLOYEE" && req.user.employeeId !== id) {
      return res
        .status(403)
        .json({ message: "You can only update your own skills" });
    }

    // 1. Find or create the skill in the master Skill catalog
    const skill = await prisma.skill.upsert({
      where: { name: skillName.trim() },
      update: {},
      create: {
        name: skillName.trim(),
        category: category || "Technical",
      },
    });

    // 2. Attach or update proficiency on the EmployeeSkill join table
    const employeeSkill = await prisma.employeeSkill.upsert({
      where: {
        employeeId_skillId: {
          employeeId: id,
          skillId: skill.id,
        },
      },
      update: {
        proficiency: proficiency || "INTERMEDIATE",
        yearsOfExperience:
          yearsOfExperience !== undefined ? Number(yearsOfExperience) : 1.0,
      },
      create: {
        employeeId: id,
        skillId: skill.id,
        proficiency: proficiency || "INTERMEDIATE",
        yearsOfExperience:
          yearsOfExperience !== undefined ? Number(yearsOfExperience) : 1.0,
      },
      include: { skill: true },
    });

    return res.status(200).json({
      message: "Skill saved to employee profile",
      data: employeeSkill,
    });
  } catch (error) {
    console.error("Upsert skill error:", error);
    return res.status(500).json({ message: "Failed to save employee skill" });
  }
};

// 5. REMOVE A SKILL FROM AN EMPLOYEE PROFILE
export const removeEmployeeSkill = async (req, res) => {
  try {
    const { id, skillId } = req.params;

    if (req.user.role === "EMPLOYEE" && req.user.employeeId !== id) {
      return res
        .status(403)
        .json({ message: "You can only modify your own skills" });
    }

    await prisma.employeeSkill.delete({
      where: {
        employeeId_skillId: {
          employeeId: id,
          skillId,
        },
      },
    });

    return res
      .status(200)
      .json({ message: "Skill removed from employee profile" });
  } catch (error) {
    console.error("Remove skill error:", error);
    return res.status(500).json({ message: "Failed to remove skill" });
  }
};
