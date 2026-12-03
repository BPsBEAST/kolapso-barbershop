const { FIXED_REMINDER_HOURS } = require('../config');
function defaultStore() {
  const weeklySchedule=Array.from({length:7},(_,weekday)=>({weekday,enabled:weekday>=2,openTime:'10:00',closeTime:'19:30'}));
  const breakPeriods=[{start:'13:00',end:'14:00'}];
  return {metadata:{businessName:'Kolapso Barbershop',businessType:'barbearia'},subscribers:[],config:{slotMinutes:15,openTime:'10:00',closeTime:'19:30',openWeekdays:[2,3,4,5,6],weeklySchedule,closedDates:[],breakPeriods,barbers:[{id:'rui',name:'Rui Silva',photo:'',photoPublicId:'',weeklySchedule:weeklySchedule.map(d=>({...d})),breakPeriods:breakPeriods.map(b=>({...b}))}],services:[{id:'corte',name:'Corte',price:13,durationMinutes:30},{id:'corte-barba',name:'Corte + Barba',price:18,durationMinutes:45},{id:'corte-contornos',name:'Corte + Contornos',price:15,durationMinutes:30},{id:'crianca',name:'Criança',price:12,durationMinutes:30}],reminderHours:FIXED_REMINDER_HOURS},bookingRequests:[]};
}
module.exports={defaultStore};