# Sarkari Jobs & Results Portal

A production-ready Indian Government Jobs, Results, Admit Cards and Sarkari Yojana portal built with:

- Cloudflare Workers (API + SSR meta injection)
- Cloudflare D1 (SQLite database)
- Cloudflare Static Assets (frontend)
- ImgBB (image hosting)
- Admin-only authentication

## Features

- Dynamic homepage with Latest Jobs, Results, Admit Cards, Sarkari Yojana, Scholarships, Admissions, Upcoming Jobs, Private Jobs and Answer Keys
- Category pages with pagination, search and SEO
- Post detail pages with rich content, tables, important links and related posts
- Admin-only login with PBKDF2 password hashing, HttpOnly session cookies, CSRF protection and login rate limiting
- Admin dashboard for posts, categories, latest updates, media, SEO and website settings
- ImgBB image upload through secure Worker endpoint
- SEO: dynamic meta tags, canonical URLs, Open Graph, JSON-LD, sitemap.xml, robots.txt, RSS feed
- Responsive design matching the reference Sarkari portal layout

## Setup

1. Install dependencies:
   ```bash
   npm install
