# AgriNest Mobile (Expo / React Native Android)

Native Android & iOS client connected to the existing AgriNest Django REST API (`/api/v1/`).

## Features Implemented (Connected to Real Backend APIs)
- **Auth**: Sign in, Sign up, Email verification, Resend verification, Forgot/Reset password, Secure token storage (`expo-secure-store`).
- **Home Dashboard**: Real `GET /api/v1/farms/summary/` metrics, 6-month activity trend chart, upcoming harvests, low-stock alerts, active orders, dark/light toggle.
- **Operations (`/(tabs)/farms`)**:
  - Farms & Crops CRUD (UUID-based matching Django models)
  - Farm Activity Logs (Fertilization, Pest Control, Irrigation, Harvest, Planting, Weeding, Pruning, Scouting, Soil Test, Maintenance)
  - Inventory & Stock Alerts (Seeds, Fertilizers, Pesticides, Herbicides, Tools, Equipment, Fuel, Packaging)
  - Farm Workers / Team Members (`/api/v1/farms/{id}/members/`)
- **Marketplace & Cart**:
  - Location & keyword search, real Django categories, Organic filter, Saved listings, My Listings, Create/Delete Listing
  - Seller contact reveal
  - Client-side multi-item Cart & Checkout (`/cart`) placing real `POST /api/v1/marketplace/orders/` requests
- **Orders & Payments**:
  - Buyer My Orders & Seller Requests with full status history timeline
  - Seller Approve / Reject (with reason) / Processing / Ready / Shipped / Delivered transitions
  - Pay at Pickup confirmation
  - Razorpay payment session initialization (`create-payment`) + clickable Google Pay, PhonePe, Paytm & generic UPI deep links
- **Reports & Analytics (`/reports`)**: Real Sales revenue, Farm summary, Harvest counts, and Inventory health report.
- **Theme**: Forest green / emerald Glass UI with persisted **Light & Dark modes**.

## Environment Variables
| Variable | Description | Example |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Base URL of the Django REST API (no trailing slash) | `https://agrinest-api.onrender.com` |

For local Android device testing on the same Wi-Fi:
```powershell
# Backend (Terminal 1)
cd backend
$env:DJANGO_ALLOWED_HOSTS = "localhost,127.0.0.1,<YOUR_LAN_IP>"
.\.venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000

# Mobile (Terminal 2)
cd apps\mobile
$env:EXPO_PUBLIC_API_URL = "http://<YOUR_LAN_IP>:8000"
npx expo start
```

## Build APK & Play Store AAB (EAS Build)
1. Update `EXPO_PUBLIC_API_URL` in `eas.json` with your deployed HTTPS backend URL.
2. Log in to Expo and run the build:
```powershell
cd apps\mobile
npx eas-cli@latest login

# Installable Android APK (testing / direct sharing)
npx eas-cli@latest build --platform android --profile preview

# Play Store App Bundle (AAB)
npx eas-cli@latest build --platform android --profile production
```

## Backend / Native Gaps (Not Faked)
These items from a full wishlist require new backend models/endpoints or a custom EAS dev build (not available in standard Expo Go):
- **Pickup OTP verification & Pickup date/time slots**: Not yet implemented in `ProduceOrder` backend model.
- **Server-side Push Notification token registration**: In-app notifications work via `/api/v1/marketplace/notifications/`; FCM/Expo Push requires a device-token backend model + EAS credentials.
- **Native Razorpay Checkout SDK**: Currently uses backend `create-payment` + UPI app deep links (`expo-linking`). Full in-app Razorpay SDK requires an EAS dev build.
- **Camera / Gallery multipart upload & GPS Map picker**: Requires installing `expo-image-picker` / `expo-location` and building a dev client (`npx eas-cli build --profile development`).
