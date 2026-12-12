import { Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { NotificationsService } from './notifications.service';

@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Request() req: any, @Query('unreadOnly') unreadOnly?: string, @Query('limit') limit?: string) {
    return this.notifications.list(req.user, {
      unreadOnly: unreadOnly === 'true',
      limit: limit ? Number(limit) : 50,
    });
  }

  @Get('unread-count')
  unreadCount(@Request() req: any) {
    return this.notifications.unreadCount(req.user);
  }

  @Post('read-all')
  markAllRead(@Request() req: any) {
    return this.notifications.markAllRead(req.user);
  }

  @Post(':id/read')
  markRead(@Request() req: any, @Param('id') id: string) {
    return this.notifications.markRead(req.user, id);
  }
}
