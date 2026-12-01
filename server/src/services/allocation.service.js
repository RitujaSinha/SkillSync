import prismadb from '../config/db.js';

export const createAllocation = async (allocationData) => {
  const {
    employeeId,
    projectId,
    startDate,
    endDate,
    allocationPercentage,
  } = allocationData;

  const start = new Date(startDate);
  const end = new Date(endDate);

  if ( !employeeId ||
    !projectId ||!startDate ||  !endDate ||
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||start > end
  ) {
    throw new Error("Invalid allocation details.");
  }

  if (
    typeof allocationPercentage !== "number" ||
    allocationPercentage <= 0 ||
    allocationPercentage > 100
  ) {
    throw new Error("Allocation percentage must be between 1 and 100.");
  }

  const [employee, project] = await Promise.all([
    prismadb.employee.findUnique({ where: { id: employeeId } }),
    prismadb.project.findUnique({ where: { id: projectId } }),
  ]);

  if (!employee) {
    throw new Error("Employee not found.");
  }

  if (!project) {
    throw new Error("Project not found.");
  }

  const overlappingAllocations = await prismadb.allocation.findMany({
    where: {
      employeeId,
      status: "active",
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: {
      allocationPercentage: true,
    },
  });

  const currentWorkload = overlappingAllocations.reduce(
    (total, allocation) => total + allocation.allocationPercentage,
    0
  );

  if (currentWorkload + allocationPercentage > 100) {
    throw new Error("Employee workload cannot exceed 100%.");
  }

  return await prismadb.allocation.create({
    data: {
      employeeId,
      projectId,
      startDate: start,
      endDate: end,
      allocationPercentage,
      status: "active",
    },
  });
};



export const getAllAllocations = async () => {
  return await prismadb.allocation.findMany({
    include: {
      employee: {
        select: {
          id: true,
          fullName: true,
          designation: true,
          department: true,
        },
      },
      project: {
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

export const getAllocationById = async (allocationId) => {
  const allocation = await prismadb.allocation.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          fullName: true,
          designation: true,
          department: true,
        },
      },
      project: {
        select: { 
          id: true,
          title: true,
          status: true,
          priority: true,
          deadline: true,
        },
      },
    },
  });

  if (!allocation) {
    throw new Error("Allocation not found.");
  }

  return allocation;
};


export const deleteAllocation = async (allocationId) => {
  const allocation = await prismadb.allocation.findUnique({ 
    where: { id: allocationId }
  });

  if (!allocation) {
    throw new Error("Allocation not found.");
  }

  if (allocation.status === "CANCELLED") {
    throw new Error("Allocation is already cancelled.");
  }

  return await prismadb.allocation.update({
    where: { id: allocationId },
    data: { status: "CANCELLED" }
  });
};
