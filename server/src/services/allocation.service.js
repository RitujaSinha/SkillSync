import prismadb from '../config/db.js';

export const createAllocation = async (allocationData) => {
    const {employeeId, projectId, startDate, endDate} = allocationData;

    const start = new Date(startDate);
    const end = new Date(endDate);

    if(!startDate || !endDate || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
        throw new Error("Invalid allocation dates.");
    }

    const [employee, project] = await Promise.all([
        prismadb.employee.findUnique({ where: { id: employeeId } }),
        prismadb.project.findUnique({ where: { id: projectId } })
    ]);

    if(!employee) {
        throw new Error("Employee not found.");
    }

    if(!project) {
        throw new Error("Project not found.");
    }

    const overlappingAllocations = await prismadb.allocation.findMany({
        where: {
            employeeId,
            status: "active",
            startDate: { lte: end },
            endDate: { gte: start }
        }
    });

    if(overlappingAllocations.length > 0) {
        throw new Error("Employee is already allocated to another project during the specified dates.");
    }

    //return allocation
    return await prismadb.allocation.create({
        data: {
            employeeId,
            projectId,
            startDate: start,
            endDate: end,
            status: "active"
        }
    });
}
