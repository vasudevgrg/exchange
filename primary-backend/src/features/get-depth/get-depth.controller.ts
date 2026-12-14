import { Controller, Get, HttpStatus, Param, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { GetDepthHandler } from './get-depth.handler';
import { GetDepthQuery } from './get-depth.interface';

@Controller('/depth')
export class GetDepthController {
  constructor(private readonly handler: GetDepthHandler) {}

  @Get()
  handleByQuery(@Query() query: GetDepthQuery, @Res() res: Response) {
    const depth = this.handler.handle(query.market ?? query.symbol ?? '');
    return res.status(HttpStatus.OK).json(depth);
  }

  @Get(':market')
  handleByParam(@Param('market') market: string, @Res() res: Response) {
    const depth = this.handler.handle(market);
    return res.status(HttpStatus.OK).json(depth);
  }
}
