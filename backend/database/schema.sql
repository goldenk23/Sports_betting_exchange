-- ENUMS
CREATE TYPE user_status AS ENUM ('active', 'inactive', 'banned');
CREATE TYPE market_status AS ENUM ('draft', 'active', 'paused', 'settling', 'settled', 'cancelled'); --draft means the market is being created and is not yet visible to users
CREATE TYPE market_category AS ENUM ('sports', 'politics', 'entertainment', 'crypto', 'weather', 'finance', 'other');
CREATE TYPE order_side AS ENUM ('buy', 'sell');
CREATE TYPE order_type AS ENUM ('limit', 'market');--limit orders specify a price, market orders execute at the best available price
CREATE TYPE order_status AS ENUM ('open', 'partially_filled', 'filled', 'cancelled');
CREATE TYPE contract_type AS ENUM ('yes', 'no');
CREATE TYPE transaction_type AS ENUM (
    'deposit','withdrawal', 'order_placed', 'order_cancelled', 'order_expired', 'trade_buy', 'trade_sell', 'settlement_payout', 'settlement_loss', 'admin_adjustment', 'fee'
);

-- USERS
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255),
    avatar_url TEXT,
    status user_status DEFAULT 'active',
    kyc_verified BOOLEAN DEFAULT FALSE,
    last_login_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_email ON users(email);--index on email for faster lookups during login and registration
CREATE INDEX idx_users_status ON users(status);--index on status for faster filtering by user status

--WALLETS
CREATE TABLE wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    available_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CHECK (available_balance >= 0),
    locked_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CHECK (locked_balance >= 0),
    total_deposited DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    total_withdrawn DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    total_pnl DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_wallets_user_id ON wallets(user_id);

-- TRANSACTIONS
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    user_id UUID NOT NULL REFERENCES users(id),
    type transaction_type NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    balance_before DECIMAL(15, 2) NOT NULL,
    balance_after DECIMAL(15, 2) NOT NULL,
    locked_balance_change DECIMAL(15, 2) DEFAULT 0.00,
    reference_type VARCHAR(50),
    reference_id UUID,
    metadata JSONB DEFAULT '{}',
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_transactions_wallet_id ON transactions(wallet_id);
CREATE INDEX idx_transactions_user_id ON transactions(user_id);
CREATE INDEX idx_transactions_type ON transactions(type);
CREATE INDEX idx_transactions_created_at ON transactions(created_at DESC);
CREATE INDEX idx_transactions_created_at_user ON transactions(user_id, created_at DESC);

-- MARKETS
CREATE TABLE markets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    category market_category NOT NULL DEFAULT 'other',
    image_url TEXT,
    expiry_time TIMESTAMP NOT NULL,
    status market_status DEFAULT 'draft',
    resolution BOOLEAN,
    resolved_at TIMESTAMP,
    yes_price DECIMAL(15, 2) DEFAULT 50.00,
    no_price DECIMAL(15, 2) DEFAULT 50.00,
    last_trade_price DECIMAL(15, 2),
    last_trade_at TIMESTAMP,
    volume_24h BIGINT DEFAULT 0,
    total_volume BIGINT DEFAULT 0,
    total_trades BIGINT DEFAULT 0,
    best_bid DECIMAL(15, 2),
    best_ask DECIMAL(15, 2),
    spread DECIMAL(15, 2),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_markets_status ON markets(status);
CREATE INDEX idx_markets_category ON markets(category);
CREATE INDEX idx_markets_expiry ON markets(expiry_time);
CREATE INDEX idx_markets_slug ON markets(slug);
CREATE INDEX idx_markets_active_expiry ON markets(status, expiry_time) WHERE status = 'active';

-- ORDERS
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id UUID NOT NULL REFERENCES markets(id),
    user_id UUID NOT NULL REFERENCES users(id),
    side order_side NOT NULL,
    type order_type NOT NULL,
    contract_type contract_type NOT NULL,
    price DECIMAL(15, 2) NOT NULL CHECK (price >= 1 AND price <= 99),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    filled_quantity INTEGER NOT NULL DEFAULT 0 CHECK (filled_quantity >= 0 AND filled_quantity <= quantity),
    status order_status DEFAULT 'pending',
    average_fill_price DECIMAL(15, 2) DEFAULT 0.00,
    total_filled_value DECIMAL(15, 2) DEFAULT 0.00,
    cancelled_at TIMESTAMP,
    expires_at TIMESTAMP,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_orders_market_id ON orders(market_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_market_status ON orders(market_id, status);
CREATE INDEX idx_orders_market_side_status ON orders(market_id, side, status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_orders_open_market ON orders(market_id, price, created_at)
    WHERE status IN ('open', 'partially_filled');

-- TRADES (Immutable)
CREATE TABLE trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id UUID NOT NULL REFERENCES markets(id),
    buy_order_id UUID NOT NULL REFERENCES orders(id),
    sell_order_id UUID NOT NULL REFERENCES orders(id),
    buyer_id UUID NOT NULL REFERENCES users(id),
    seller_id UUID NOT NULL REFERENCES users(id),
    contract_type contract_type NOT NULL,
    price DECIMAL(15, 2) NOT NULL,
    quantity INTEGER NOT NULL,
    total_value DECIMAL(15, 2) NOT NULL,
    buyer_fee DECIMAL(15, 2) DEFAULT 0.00,
    seller_fee DECIMAL(15, 2) DEFAULT 0.00,
    taker_order_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_trades_market_id ON trades(market_id);
CREATE INDEX idx_trades_buyer_id ON trades(buyer_id);
CREATE INDEX idx_trades_seller_id ON trades(seller_id);
CREATE INDEX idx_trades_market_created ON trades(market_id, created_at DESC);
CREATE INDEX idx_trades_user_created ON trades(buyer_id, created_at DESC);


-- SETTLEMENTS
CREATE TABLE settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id UUID NOT NULL UNIQUE REFERENCES markets(id),
    status VARCHAR(20) DEFAULT 'pending',
    resolution BOOLEAN NOT NULL,
    total_payout DECIMAL(15, 2) DEFAULT 0.00,
    winning_contract_type contract_type NOT NULL,
    processed_positions INTEGER DEFAULT 0,
    total_positions INTEGER DEFAULT 0,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- POSITIONS (For portfolio queries)
CREATE TABLE positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    market_id UUID NOT NULL REFERENCES markets(id),
    contract_type contract_type NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    average_entry_price DECIMAL(15, 2) DEFAULT 0.00,
    total_cost DECIMAL(15, 2) DEFAULT 0.00,
    realized_pnl DECIMAL(15, 2) DEFAULT 0.00,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, market_id, contract_type)
);
CREATE INDEX idx_positions_user_id ON positions(user_id);
CREATE INDEX idx_positions_market_id ON positions(market_id);


-- PRICE SNAPSHOTS (For charts)
CREATE TABLE price_snapshots (
    id BIGSERIAL PRIMARY KEY,
    market_id UUID NOT NULL REFERENCES markets(id),
    yes_price DECIMAL(15, 2) NOT NULL,
    no_price DECIMAL(15, 2) NOT NULL,
    volume BIGINT DEFAULT 0,
    snapshot_time TIMESTAMP NOT NULL,
    interval_type VARCHAR(10) NOT NULL,
    open_price DECIMAL(15, 2),
    high_price DECIMAL(15, 2),
    low_price DECIMAL(15, 2),
    close_price DECIMAL(15, 2),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_price_snapshots_market_time ON price_snapshots(market_id, snapshot_time DESC);
CREATE INDEX idx_price_snapshots_market_interval ON price_snapshots(market_id, interval_type, snapshot_time DESC);