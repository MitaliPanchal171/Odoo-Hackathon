# Expense Reimbursement System

A comprehensive expense reimbursement system built with the MERN stack, featuring role-based access control, multi-level approval workflows, and modern UI design.

## Features

### Core Functionality
- **Authentication & User Management**: Secure JWT-based authentication with role-based access
- **Company Management**: Auto-creation of companies with configurable currency and approval settings
- **Expense Submission**: Employees can submit expenses with different currencies and categories
- **Approval Workflows**: Configurable approval thresholds and multi-level approval system
- **Role-Based Access**: Admin, Manager, and Employee roles with different permissions

### User Roles
- **Admin**: Can create/manage users, view all expenses, approve high-value expenses
- **Manager**: Can approve expenses assigned to them, view team expenses
- **Employee**: Can submit expenses, view their own expense history

### Key Features
- Multi-currency support
- Configurable approval thresholds
- Expense categorization
- Approval history tracking
- Real-time status updates
- Responsive modern UI with Tailwind CSS

## Tech Stack

### Backend
- **Node.js** with Express.js
- **MongoDB** with Mongoose ODM
- **JWT** for authentication
- **bcryptjs** for password hashing
- **express-validator** for input validation

### Frontend
- **React** with TypeScript
- **Tailwind CSS** for styling
- **Axios** for API calls
- **React Router** for navigation
- **Context API** for state management

## Installation & Setup

### Prerequisites
- Node.js (v14 or higher)
- MongoDB (local or cloud instance)
- npm or yarn

### Backend Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Environment Configuration**:
   Create a `.env` file in the root directory:
   ```env
   NODE_ENV=development
   MONGODB_URI=mongodb://localhost:27017/expense-reimbursement
   JWT_SECRET=your_jwt_secret_key_here_change_in_production
   PORT=5000
   ```

3. **Start the server**:
   ```bash
   npm run server
   ```

### Frontend Setup

1. **Navigate to client directory**:
   ```bash
   cd client
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the development server**:
   ```bash
   npm start
   ```

### Full Stack Development

To run both backend and frontend simultaneously:
```bash
npm run dev
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new company and admin user
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user info

### Users (Admin only)
- `GET /api/users` - Get all users in company
- `POST /api/users` - Create new user
- `PUT /api/users/:id` - Update user role/manager
- `DELETE /api/users/:id` - Deactivate user
- `GET /api/users/managers` - Get all managers

### Expenses
- `POST /api/expenses` - Submit new expense
- `GET /api/expenses` - Get user's expenses
- `GET /api/expenses/pending` - Get pending approvals (Manager/Admin)
- `PUT /api/expenses/:id/approve` - Approve expense
- `PUT /api/expenses/:id/reject` - Reject expense
- `GET /api/expenses/:id` - Get expense details

## Usage

### Getting Started

1. **Register a Company**: 
   - Visit the application and click "Create a new company account"
   - Fill in company details and admin user information
   - The system will automatically create your company and set you as admin

2. **Admin Setup**:
   - Create employees and managers
   - Assign manager relationships
   - Configure approval thresholds (optional)

3. **Employee Usage**:
   - Submit expense claims with amount, category, description, and date
   - View expense history and approval status
   - Track approval progress

4. **Manager/Admin Approval**:
   - Review pending expenses
   - Approve or reject with comments
   - View approval history

### Approval Workflow

The system supports flexible approval workflows:

1. **Threshold-based**: Different approval levels based on expense amount
2. **Role-based**: Manager approval for low amounts, Admin for high amounts
3. **Hierarchical**: Employees report to managers who can approve their expenses

## Configuration

### Approval Thresholds
Admins can configure approval thresholds in the company settings:
- Amount thresholds for different approval levels
- Default approval flow (manager or admin)
- Currency-specific settings

### Supported Currencies
- USD, EUR, GBP, INR, CAD, AUD
- Multi-currency expense support
- Company base currency configuration

## Development

### Project Structure
```
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── contexts/       # React contexts
│   │   └── ...
├── models/                 # MongoDB models
├── routes/                 # Express routes
├── middleware/             # Express middleware
└── server.js              # Main server file
```

### Key Components
- **AuthContext**: Manages authentication state
- **Dashboard**: Main application interface
- **ExpenseForm**: Expense submission form
- **UserManagement**: Admin user management
- **PendingApprovals**: Approval workflow interface

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details

## Support

For support or questions, please open an issue in the repository.
