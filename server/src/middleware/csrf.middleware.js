const allowedOrigin = new URL(
    process.env.CLIENT_URL || "http://localhost:5173"
).origin;

const SAFE_METHODS = new Set([
    "GET",
    "HEAD",
    "OPTIONS"
]);

export const csrfProtection = (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
        return next();
    }

    const origin = req.headers.origin;

    if (origin) {
        if (origin === allowedOrigin) {
            return next();
        }

        return res.status(403).json({
            message: "Request origin is not allowed"
        });
    }

    const referer = req.headers.referer;

    if (referer) {
        try {
            if (new URL(referer).origin === allowedOrigin) {
                return next();
            }
        } catch {
            // Invalid referer.
        }
    }

    return res.status(403).json({
        message: "Request origin could not be verified"
    });
};