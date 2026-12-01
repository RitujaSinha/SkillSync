import * as allocationService from "../services/allocation.service.js";


export const createAllocation = async (req, res, next) => {
    try {
        const allocation = await allocationService.createAllocation(req.body);

        return res.status(201).json({
            success: true,
            message: "Employee allocated successfully",
            data: allocation,
        });
    } catch (error) {
        next(error);
    }
};


export const getAllAllocations = async (req, res, next) => {
    try {
        const allocations = await allocationService.getAllAllocations();

        return res.status(200).json({
            success: true,
            message: "Allocations retrieved successfully",
            count: allocations.length,
            data: allocations,
        });

    } catch (error) {
        next(error);
    }   
}


export const getAllocationById = async (req, res, next) => {
    try {
        const {id} = req.params;
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Allocation ID is required",
            });
        }

        const allocation = await allocationService.getAllocationById(id);
        return res.status(200).json({
            success: true,
            message: "Allocation retrieved successfully",
            data: allocation,
        });
    } catch (error) {
        next(error);
    }       
}


export const deleteAllocation = async (req, res, next) => {
    try {
        const {id} = req.params;
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Allocation ID is required",
            });
        }
        const allocation = await allocationService.deleteAllocation(id);
        return res.status(200).json({
            success: true,
            message: "Allocation deleted successfully",
            data: allocation,
        });
    } catch (error) {
        next(error);
    }
};