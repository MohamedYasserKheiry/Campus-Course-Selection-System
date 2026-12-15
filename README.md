# Campus Course Selection System

A web-based university course management platform built with **Node.js, Express.js, EJS, and MySQL**. The system provides dedicated interfaces for administrators, students, and teachers to manage academic information and course registration.

## Overview

The Campus Course Selection System is designed to simplify university academic administration by bringing student management, teacher management, and course registration into one web application.

It features role-based access and dedicated dashboards that allow each type of user to perform their respective tasks.

## Features

### Administrator
- Manage administrator information.
- Add, update, and delete student records.
- Add, update, and delete teacher records.
- Manage and view academic departments and colleges.
- View courses and student course selections.

### Student
- Access a dedicated student dashboard.
- Browse available courses.
- Select and withdraw from courses.
- Detect scheduling conflicts during course registration.
- View personal academic information.

### Teacher
- Access a dedicated teacher dashboard.
- View assigned courses.
- Open or close course registration.
- Manage personal information.

### Authentication & Access Control
- Login system with role-based access.
- Session-based authentication.
- Separate dashboards for administrators, students, and teachers.

## Tech Stack

| Technology | Purpose |
|---|---|
| JavaScript (Node.js) | Backend development |
| Express.js | Web application framework |
| EJS | Dynamic server-side page rendering |
| MySQL | Relational database |
| MySQL2 | Database connectivity |
| HTML | Web page structure |
| CSS | Interface styling |
| Express Session | Session management |

## Project Structure

```text
Campus-Course-Selection-System/
│
├── public/
│   └── Static assets (CSS, JavaScript, images)
│
├── views/
│   ├── admin-dashboard.ejs
│   ├── login.ejs
│   ├── personal-info.ejs
│   ├── student-dashboard.ejs
│   └── teacher-dashboard.ejs
│
├── server.js
├── package.json
├── package-lock.json
├── .env.example
└── .gitignore
```

## Getting Started

### Prerequisites

- Node.js
- npm
- MySQL Server

### 1. Clone the Repository

```bash
git clone https://github.com/MohamedYasserKheiry/Campus-Course-Selection-System.git

cd Campus-Course-Selection-System
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root directory using `.env.example` as a reference.

Configure your local MySQL connection:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_database_password
DB_NAME=PROJECT_DB
SESSION_SECRET=your_session_secret
PORT=3000
```

### 4. Configure the Database

Create a MySQL database named `PROJECT_DB` and import or create the required tables.

**Note:** The database schema must be prepared separately; a SQL database export is not currently included in this repository.

### 5. Start the Application

```bash
npm start
```

Open your browser and visit:

```text
http://localhost:3000
```

## Application Architecture

The application follows a server-side rendered architecture:

- **Frontend:** EJS templates and static assets.
- **Backend:** Node.js and Express.js.
- **Database:** MySQL.
- **Authentication:** Express Session.

## Security Note

Environment variables and database credentials are excluded from version control. The `.env.example` file provides the configuration template.

## Author

**Yasser**

Software Developer

GitHub: [MohamedYasserKheiry](https://github.com/MohamedYasserKheiry)

---

*Developed as an academic web development project.*
