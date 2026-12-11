Sara signing key backup (saved here at the repo owner's request).

Files in this folder:
- sara-v10.keystore : Android signing keystore, alias: sara
  Subject: CN=Sara, O=Sweetcoinss, C=LY
  Created for Sara Android v10 (versionCode 9), also used for v11 (versionCode 10).
  The original Sara key (sara-upload.jks) was lost, so all future cloud updates
  must be signed with THIS key, otherwise phones reject them as a different signer.

- sara-v10.keystore.password.txt : store/key password (same password for store and key).

Sign a future aligned APK:
  apksigner sign --ks sara-v10.keystore --ks-pass pass:<password-in-txt> --key-pass pass:<password-in-txt> --ks-key-alias sara --out sara.apk aligned.apk

WARNING: this repository is public. Anyone can download these files and sign
malicious updates that phones would trust. Keep a private copy as well and
consider rotating this key if you suspect misuse.
