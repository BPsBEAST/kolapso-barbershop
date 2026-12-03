const { FIXED_REMINDER_HOURS } = require('../config');

function defaultStore() {
  return {
    metadata: {
      businessName: 'Negócio sem nome',
      businessType: 'geral'
    },
    subscribers: [],
    config: {
      slotMinutes: 30,
      openTime: '09:00',
      closeTime: '18:00',
      openWeekdays: [1, 2, 3, 4, 5],
      weeklySchedule: [
        { weekday: 0, enabled: false, openTime: '09:00', closeTime: '18:00' },
        { weekday: 1, enabled: true, openTime: '09:00', closeTime: '18:00' },
        { weekday: 2, enabled: true, openTime: '09:00', closeTime: '18:00' },
        { weekday: 3, enabled: true, openTime: '09:00', closeTime: '18:00' },
        { weekday: 4, enabled: true, openTime: '09:00', closeTime: '18:00' },
        { weekday: 5, enabled: true, openTime: '09:00', closeTime: '18:00' },
        { weekday: 6, enabled: false, openTime: '09:00', closeTime: '18:00' }
      ],
      closedDates: [],
      breakPeriods: [],
      barbers: [
        {
          id: 'barbeiro-1',
          name: 'Barbeiro principal',
          photo: '',
          photoPublicId: '',
          weeklySchedule: [
            { weekday: 0, enabled: false, openTime: '09:00', closeTime: '18:00' },
            { weekday: 1, enabled: true, openTime: '09:00', closeTime: '18:00' },
            { weekday: 2, enabled: true, openTime: '09:00', closeTime: '18:00' },
            { weekday: 3, enabled: true, openTime: '09:00', closeTime: '18:00' },
            { weekday: 4, enabled: true, openTime: '09:00', closeTime: '18:00' },
            { weekday: 5, enabled: true, openTime: '09:00', closeTime: '18:00' },
            { weekday: 6, enabled: false, openTime: '09:00', closeTime: '18:00' }
          ],
          breakPeriods: []
        }
      ],
      services: [
        {
          id: 'corte',
          name: 'Corte de cabelo',
          price: 12,
          durationMinutes: 30
        }
      ],
      reminderHours: FIXED_REMINDER_HOURS
    },
    bookingRequests: []
  };
}

module.exports = { defaultStore };
