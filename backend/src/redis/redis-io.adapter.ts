/*
=========================================================================================
                 RedisIoAdapter - How This File Works (Simple Mental Model)
=========================================================================================

Think of "Redis Adapter" as:
"A new MESSAGE DELIVERY SYSTEM for Socket.IO."

Normally, Socket.IO can deliver messages only inside ONE server.

The Redis Adapter replaces the normal delivery system with one that sends
messages through Redis so ALL servers can communicate.

=========================================================================================
                               Application Starts
=========================================================================================

                                NestJS
                                  │
                                  ▼
                      new RedisIoAdapter()
                                  │
                                  ▼
                     connectToRedis(config)
                                  │
                                  ▼
                   Read REDIS_URL from config
                                  │
                                  ▼
                 redis://localhost:6379 (default)
                                  │
                                  ▼
                       createClient(redisUrl)
                                  │
                 ┌────────────────┴────────────────┐
                 ▼                                 ▼
        +------------------+              +------------------+
        |    pubClient     |              |    subClient     |
        |                  |              |                  |
        | Sends messages   |              | Receives messages|
        +------------------+              +------------------+
                 │                                 │
                 └──────────────┬──────────────────┘
                                ▼
                    Connect both clients to Redis
                                │
                                ▼
                  createAdapter(pubClient, subClient)
                                │
                                ▼
        Builds a NEW MESSAGE DELIVERY SYSTEM
              that knows how to use Redis
                                │
                                ▼
         Store it inside adapterConstructor
                                │

=========================================================================================
                Later... NestJS wants to create Socket.IO
=========================================================================================

                                │
                                ▼
                createIOServer(port, options)
                                │
                                ▼
             Create a NORMAL Socket.IO Server
                    (default delivery system)
                                │
                                ▼
          server.adapter(adapterConstructor)
                                │
                                ▼
        Replace the default delivery system
                  with the Redis one
                                │
                                ▼
          Socket.IO now sends messages
                through Redis

=========================================================================================
                        Runtime Communication
=========================================================================================

                  Server 1                          Server 2

              Client A                             Client B
                 │                                    ▲
                 ▼                                    │
          Socket.IO Server                     Socket.IO Server
                 │                                    ▲
                 │                                    │
                 ▼                                    │
        Redis Message Delivery System                 │
                 │                                    ▲
                 └──────────────► Redis ◄─────────────┘
                                   │
                                   ▼
                     Redis forwards messages
                     to every connected server

Result:
If Client A sends a message to Server 1,
Client B connected to Server 2 also receives it.

=========================================================================================
                         What each thing means
=========================================================================================

IoAdapter
    = The bridge that lets NestJS use Socket.IO.

pubClient
    = Sends messages TO Redis.

subClient
    = Listens for messages FROM Redis.

createAdapter(...)
    = Builds a Redis-based message delivery system.

adapterConstructor
    = Stores that delivery system for later use.

server.adapter(...)
    = Tells Socket.IO:
      "Stop using your normal delivery system.
       Use this Redis-based one instead."

Redis Adapter
    = A message delivery system that lets multiple
      Socket.IO servers exchange messages through Redis.

=========================================================================================
                              One-line Summary
=========================================================================================

NestJS
   │
   ▼
Create Socket.IO Server
   │
   ▼
Replace its normal message delivery system
with a Redis-based delivery system
   │
   ▼
Now every Socket.IO server shares messages through Redis
and behaves like one large server.

=========================================================================================
*/

import { IoAdapter } from "@nestjs/platform-socket.io";//It is a translator that allows NestJS to work with Socket.IO, enabling real-time communication between the server and clients.
import { ServerOptions } from "socket.io";//Think of ServerOptions as a settings template for a Socket.IO server.
import {createAdapter } from '@socket.io/redis-adapter';//This function is like a bridge that connects Socket.IO with Redis, allowing them to work together for real-time communication across multiple servers.
import { createClient } from 'redis';//This function is like a key that opens the door to a Redis server, allowing your application to connect and interact with it.
import { ConfigService } from "@nestjs/config";

export class RedisIoAdapter extends IoAdapter {
    private adapterConstructor: ReturnType<typeof createAdapter> | null = null;//This variable will hold the function that creates the Redis adapter for Socket.IO, but it starts off as null because we haven't set it up yet.

    async connectToRedis(configService: ConfigService): Promise<void> {
        const redisUrl = configService.get('REDIS_URL')||'redis://localhost:6379';

        const pubClient = createClient({ url: redisUrl });//This line creates a new Redis client that will be used to publish messages to Redis.
        const subClient = pubClient.duplicate();//This line creates a duplicate of the Redis client that will be used to subscribe to messages from Redis.
        await Promise.all([pubClient.connect(), subClient.connect()]);//This line waits for both the publishing and subscribing clients to connect to the Redis server before proceeding.
        
        this.adapterConstructor = createAdapter(pubClient, subClient);//This line sets up the Redis adapter for Socket.IO using the publishing and subscribing clients we just created.
        console.log('✅ Redis IO Adapter connected');
    }

    createIOServer(port: number, options?: ServerOptions): any {
        if (!this.adapterConstructor) {
            throw new Error('Redis adapter is not initialized. Call connectToRedis() first.');
        }
        const server = super.createIOServer(port, options);//This line creates a new Socket.IO server using the parent class's method, which sets up the basic server functionality.
        server.adapter(this.adapterConstructor);//This line applies the Redis adapter to the Socket.IO server, enabling it to use Redis for message broadcasting and handling across multiple server instances.
        return server;
    }
}