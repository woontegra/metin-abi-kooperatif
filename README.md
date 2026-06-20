# Kooperatif Aidat Takip Sistemi

Electron tabanlı, çevrimdışı çalışan kooperatif aidat ve cari takip masaüstü uygulaması.

## Teknoloji

- Electron
- React + TypeScript
- SQLite (better-sqlite3)
- electron-vite

## Geliştirme

```bash
npm install
npm run dev
```

## Derleme

```bash
npm run build
```

Windows NSIS installer için `npm run build` sonrası electron-builder yapılandırması kullanılabilir.

## Veritabanı

SQLite veritabanı kullanıcı veri klasöründe saklanır:

`%APPDATA%/kooperatif-aidat-takip/data/kooperatif.db`

## Modüller (İlk Aşama)

- Dashboard
- Ortaklar (CRUD + detay sekmeleri)
- Cari hareket görüntüleme (ortak detayında)
- Diğer modüller placeholder olarak hazır

## Lisans

İleride lisans sistemi eklenebilir yapıda tasarlanmıştır. Şu an lisans kontrolü yapılmaz.
