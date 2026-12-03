const { getBookingNotificationChannel }=require('../config');
const { getWhatsAppConfig }=require('./whatsapp');
const { getEmailConfig }=require('./email');
function bookingEnabled(){return process.env.ENABLE_ONLINE_BOOKING==='true' && Boolean(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_KEY) && process.env.STORAGE_MODE==='supabase' && process.env.ADMIN_PASSWORD_HASH && (getBookingNotificationChannel()==='email'?getEmailConfig():getWhatsAppConfig()));}
module.exports={bookingEnabled};