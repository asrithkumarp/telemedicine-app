# Telemedicine App Deployment Guide

This guide explains how to deploy the telemedicine video chat application to various platforms.

## Prerequisites

- Node.js 14 or higher
- npm (Node Package Manager)
- A hosting platform account (Heroku, Render, DigitalOcean, etc.)

## Quick Start

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
- Copy `.env.example` to `.env`
- Modify variables as needed

3. Start the server:
```bash
npm start
```

## Deployment Options

### 1. Heroku Deployment

1. Install Heroku CLI
2. Login to Heroku:
```bash
heroku login
```

3. Create a new Heroku app:
```bash
heroku create your-app-name
```

4. Push to Heroku:
```bash
git push heroku main
```

5. Set environment variables:
```bash
heroku config:set NODE_ENV=production
heroku config:set ALLOWED_ORIGINS=https://your-app-name.herokuapp.com
```

### 2. Render Deployment

1. Create a new Web Service on Render
2. Connect your repository
3. Set environment variables in Render Dashboard
4. Deploy

### 3. DigitalOcean App Platform

1. Create a new app on DigitalOcean App Platform
2. Connect your repository
3. Configure environment variables
4. Deploy

## Production Considerations

1. SSL/HTTPS is required for:
   - WebRTC in production
   - Secure media permissions
   - Socket.io connections

2. TURN Server:
   - Required for clients behind strict firewalls
   - Configure TURN server credentials in environment variables
   - Recommended providers: Twilio, XirSys

3. Scaling:
   - Use Redis for Socket.io in multi-server setups
   - Configure sticky sessions for load balancers

## Security Notes

1. Implement authentication before production use
2. Use secure room generation
3. Add rate limiting
4. Enable CORS only for trusted origins
5. Monitor active connections

## Support

For issues and support:
1. Check the logs: `heroku logs --tail` (for Heroku)
2. Monitor the health endpoint: `/health`
3. Check server console for connection logs

## Environment Variables

- `PORT`: Server port (default: 3000)
- `HOST`: Server host (default: 0.0.0.0)
- `NODE_ENV`: Environment (development/production)
- `ALLOWED_ORIGINS`: Comma-separated list of allowed CORS origins
- `TURN_SERVER_URL`: TURN server URL (optional)
- `TURN_SERVER_USERNAME`: TURN server username (optional)
- `TURN_SERVER_CREDENTIAL`: TURN server credential (optional)