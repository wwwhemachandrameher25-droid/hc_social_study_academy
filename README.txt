MOBILE SE SETUP
1. Firebase: project banaiye, Authentication > Email/Password ON, Firestore banaiye, firestore.rules paste karke Publish.
2. GitHub: zip extract karke sab files upload kijiye (folders ke saath). .env kabhi upload mat kijiye.
3. Netlify: "Import from GitHub" (drag-drop se login backend nahi chalega).
4. Netlify > Environment variables: .env.example ke saare naam, asli values ke saath. Phir Deploy.
5. Firebase Auth > Settings > Authorized domains mein Netlify domain jodiye.
6. Admin email se account banaiye, inbox se verify kijiye, dobara login kijiye.
PDF: Drive mein upload > Share > "Anyone with the link" > link Admin > Add PDF mein paste.
Dhyan: aisa link jisko mil jaye wo bina login PDF khol sakta hai.

DRIVE UPLOAD
Google Cloud (Firebase wala project) > Google Drive API Enable > OAuth consent screen (apna email Test user) > Credentials > OAuth Client ID > Web application > Authorized JavaScript origins: apna Netlify URL. Client ID ko Netlify me GOOGLE_CLIENT_ID me daalo, phir Redeploy.
