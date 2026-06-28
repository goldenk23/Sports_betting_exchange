import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    OnGatewayConnection,//this is used to handle WebSocket connection events
    OnGatewayDisconnect,
    ConnectedSocket,
    MessageBody,
} from '@nestjs/websockets';

import { Server, Socket } from 'socket.io';
import { Injectable, Inject, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OrderService } from '../order/order.service';


/**
 *                 NestJS
                   │
                   ▼
        Create a Socket.IO Server
                   │
                   ▼
      Apply these settings before starting

      ✓ CORS
      ✓ Heartbeat
      ✓ Credentials
 */

@WebSocketGateway({
    cors: {
        origin: process.env.WEB_SOCKET_CORS_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:3000',
        credentials: true,//This line allows the server to accept requests that include credentials (like cookies or HTTP authentication) from the specified origin.
    },
    // Heartbeat configuration
    pingInterval: 10000, // Send a ping every 10 seconds
    pingTimeout: 5000, // Wait for a pong for 5 seconds before considering the connection closed
})

@Injectable()
export class MarketGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;
    constructor(
        private jwtService: JwtService,
        @Inject('ORDER_PLACEMENT_SERVICE')
        private orderService: OrderService,
    ) { }

    /**
     * Handles client connection
     */
    async handleConnection(client: Socket) {// socket is the connection between the client and the server, allowing them to communicate in real-time.
        try {
            // extract the token from  websocket client's handshake(connection request)
            const token = client.handshake.auth.token || client.handshake.headers.authorization?.split(' ')[1];

            if (!token) {
                client.disconnect();
                return;
            }

            // verify the jwt token
            const payload = this.jwtService.verify(token as string);
            client.data.userId = payload.sub; // attach userId to the client object for later use
            client.data.email = payload.email;
            // Join a per-user room so order-update events can be delivered to all of
            // this user's sockets (across instances, via the Redis socket.io adapter).
            await client.join(`user-${payload.sub}`);
            console.log(`Client connected: ${client.id}, User ID: ${client.data.userId}`);
        } catch (error: any) {
            console.error('❌ WebSocket authentication failed:', error.message);
            client.disconnect();
        }
    }

    /**
     * Handle client disconnection
     */
    handleDisconnect(client: Socket) {
        console.log(`Client disconnected: ${client.id}, User ID: ${client.data.userId}`);
    }

    /**
     * join a market room
     */
    @SubscribeMessage('join-Market')
    async handleJoinMarket(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: { marketId: string },
    ) {
        const { marketId } = data;
        const roomName = `market-${marketId}`;
        await client.join(roomName);
        console.log(`Client ${client.id} joined room: ${roomName}`);

        // send user the orderBook
        const orderBook = await this.orderService.getOrderBook(marketId);
        client.emit('orderBook-update', { marketId, orderBook });

        return { message: `Joined market room: ${roomName}` };
    }

    /**
     * Leave a market room
     */
    @SubscribeMessage('leave-Market')
    async handleLeaveMarket(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: { marketId: string },
    ) {
        const { marketId } = data;
        const roomName = `market-${marketId}`;
        await client.leave(roomName);
        console.log(`Client ${client.id} left room: ${roomName}`);
        return { message: `Left market room: ${roomName}` };
    }

    /**
     * place order via webSocket
     */
    @SubscribeMessage('place-order')
    async handlePlaceOrder(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: any,
    ){
        try{
            const userId = client.data.userId;
            const result = await this.orderService.placeOrder(userId, data);
            client.emit('order-placed', result);
        } catch (error) {
            console.error('❌ Error placing order:', error);
            client.emit('order-error', { message: 'Failed to place order' });
        }
    }

    /**
     * Broadcast a full order book snapshot to everyone in a market room.
     * Called by OrderService after an order is placed/cancelled (post-commit).
     * The Redis socket.io adapter fans this out across all server instances, so
     * we emit exactly once here — no app-level pub/sub re-broadcast needed.
     */
    emitOrderBook(marketId: string, orderBook: any) {
        this.server?.to(`market-${marketId}`).emit('orderBook-update', { marketId, orderBook });
    }

    /**
     * Broadcast an executed trade to everyone in a market room.
     */
    emitTrade(marketId: string, trade: any) {
        this.server?.to(`market-${marketId}`).emit('trade', { marketId, trade });
    }

    /**
     * Notify a single user that one of their orders changed state.
     * type: 'new' | 'partial' | 'filled' | 'cancelled'
     */
    emitOrderUpdate(userId: string, type: string, order: any) {
        if (!userId) return;
        this.server?.to(`user-${userId}`).emit('order-update', { type, order });
    }
}