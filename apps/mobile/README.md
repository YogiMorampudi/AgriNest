# AgriNest Mobile (Expo / React Native Android)

Native Android client connected to the existing AgriNest Django REST API (`/api/v1/`).

## Features Implemented (Connected to Real Backend APIs)
- **Auth & Security**: Sign in, Sign up, Email verification, Resend verification, Forgot/Reset password, JWT refresh rotation (`client_type: "mobile"`), encrypted refresh-token persistence (`expo-secure-store`).
- **Home & Notifications**: Live `GET /api/v1/farms/summary/` analytics, 6-month activity trend, upcoming harvests, stock/expiry alert counts, notification bell, dedicated Notification Center (`/notifications`), and Expo push-token registration (`/api/v1/marketplace/notifications/register-device/`).
- **Operations (`/(tabs)/farms`, `/farms/[id]`, `/crops/[id]`, `/inventory/[id]`)**:
  - Farms & Crops CRUD with cover/crop photo uploads (`expo-image-picker` camera & gallery + multipart upload progress & CSRF retry)
  - Crop Growth Stage & Plant Health Logs (`/api/v1/crops/{id}/stages/`) + harvest-to-listing launch
  - Dedicated Operations filters for Fertilizers, Pesticides, Irrigation, Harvest, and Workers (`/api/v1/farms/{id}/members/` including role changes)
  - Inventory CRUD, Stock Movements (`purchase`, `usage`, `return`, `waste`), low-stock & expiry alerts
- **Marketplace, Location, Enquiries & Cart (`/(tabs)/market`, `/market/[id]`, `/cart`, `/enquiries`, `/admin`)**:
  - GPS near-me discovery & distance sorting (`expo-location`), PIN/city/state/country/price filters, interactive pin map & Google Maps pickup directions
  - Create/Edit/Delete listings with camera/gallery photos, farm/crop links, availability controls
  - Buyer Enquiries & Seller Replies (`/enquiries`), Listing Reports, Super Admin moderation (`/admin`)
  - Multi-item Cart & Checkout (`/cart`) with idempotency protection, partial-failure recovery, pickup date/time slot selection, and live advance-payment UPI discount calculation (`/api/v1/marketplace/payment-config/`)
- **Orders & Payments (`/(tabs)/orders`, `/orders/[id]`)**:
  - Buyer My Orders, Seller Sales, and Payments history tabs
  - Seller approve/reject/processing/ready/shipped/delivered with status notes
  - 6-digit Pickup OTP generation, buyer OTP view, seller OTP verification & regenerate
  - Razorpay UPI order creation (`create-payment`), UPI app deep links, server signature verification (`verify-payment`), failure reporting (`payment-failed`), Pay at Pickup confirmation (`confirm-pickup-payment`), and Razorpay refunds (`refund`)
- **Reports & Analytics (`/reports`)**: Farm/Crop analytics, Sales & Ledger breakdown, Inventory Health, and CSV report export via OS share sheet.

## Environment Variables
| Variable | Description | Example |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Base URL of the Django REST API (no trailing slash) | `https://agrinest-api.onrender.com` |

## Build Installable Android APK (EAS Build)
1. Verify `EXPO_PUBLIC_API_URL` in `eas.json` points to your live HTTPS backend URL.
2. For Android remote push notifications in standalone APKs, place `google-services.json` (Firebase Android app config) and configure `android.googleServicesFile` in `app.json`, plus upload FCM V1 credentials to EAS (`eas credentials`).
3. Log in to Expo and start the preview APK build:
```powershell
cd apps\mobile
npx eas-cli@latest login

# Installable Android APK (internal testing)
npx eas-cli@latest build --platform android --profile preview

# Play Store App Bundle (AAB)
npx eas-cli@latest build --platform android --profile production
```
