export function notFound(req,res){res.status(404).json({success:false,message:"Route not found"});}
export function errorHandler(err,req,res,next){console.error(err.message);const status=err.status||500;const isProduction=process.env.NODE_ENV==="production";res.status(status).json({success:false,message:status>=500&&isProduction?"Server error":err.message||"Server error"});}
