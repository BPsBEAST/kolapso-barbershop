const express = require('express');
const clientConfigRouter = require('./clientConfig');
const businessesRouter = require('./businesses');
const availabilityRouter = require('./availability');
const bookingsRouter = require('./bookings');
const subscribersRouter = require('./subscribers');
const adminRouter = require('./admin');
const cronRouter = require('./cron');
const pagesRouter = require('./pages');

const { bookingEnabled }=require('../services/readiness');
function mountRoutes(app) {
  app.get('/api/booking-status',(req,res)=>res.json({enabled:bookingEnabled()}));
  app.use(clientConfigRouter);
  app.use('/api', businessesRouter);
  app.use('/api', availabilityRouter);
  app.use('/api', bookingsRouter);
  app.use('/api', subscribersRouter);
  app.use('/api', adminRouter);
  app.use('/api', cronRouter);
  app.use(pagesRouter);
}

module.exports = { mountRoutes };
