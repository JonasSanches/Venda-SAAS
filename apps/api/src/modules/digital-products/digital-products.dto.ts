import { Transform } from "class-transformer";
import { IsEmail, IsIn, MaxLength } from "class-validator";
export class DigitalCheckoutDto{
  @Transform(({value}) => typeof value === "string" ? value.trim() : value)
  @IsEmail({}, {message:"Informe um e-mail válido para liberar o download"})
  @MaxLength(254) email!:string;
  @IsIn(["PDF","KINDLE"])format!:"PDF"|"KINDLE";
}
