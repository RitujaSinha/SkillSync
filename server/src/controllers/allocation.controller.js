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