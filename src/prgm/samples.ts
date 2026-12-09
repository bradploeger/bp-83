// Starter programs, written as TI-BASIC text (one statement per line).
import { unitsProgram } from "./units";
export const SAMPLES: Record<string, string> = {
  UNITS: unitsProgram(),
  QUADFORM: `ClrHome
Disp "AX²+BX+C=0"
Prompt A,B,C
B²-4AC→D
If D<0
Then
Disp "NO REAL ROOTS"
Else
Disp "X=",(⁻B+√(D))/(2A)
Disp "X=",(⁻B-√(D))/(2A)
End`,
  GUESS: `ClrHome
randInt(1,100)→N
0→T
Disp "I PICKED 1–100"
Repeat G=N
Input "GUESS? ",G
T+1→T
If G<N
Disp "HIGHER"
If G>N
Disp "LOWER"
End
Disp "GOT IT IN",T`,
  MOVEDOT: `StoreGDB 9
FnOff
ClrDraw
AxesOff
Text(1,1,"ARROWS MOVE · CLEAR ENDS")
31→R:47→C:0→K
Repeat K=45
Pxl-On(R,C)
getKey→K
If K
Then
Pxl-Off(R,C)
R+(K=34)-(K=25)→R
C+(K=26)-(K=24)→C
max(8,min(62,R))→R
max(0,min(94,C))→C
End
End
ClrDraw
RecallGDB 9`,
  MENUDEMO: `Lbl M
Menu("SHAPES","CIRCLE",C,"SQUARE",S,"QUIT",Q)
Lbl C
ClrDraw
Circle(0,0,5)
DispGraph
Pause
Goto M
Lbl S
ClrDraw
Line(⁻5,⁻5,5,⁻5):Line(5,⁻5,5,5)
Line(5,5,⁻5,5):Line(⁻5,5,⁻5,⁻5)
DispGraph
Pause
Goto M
Lbl Q
ClrDraw
ClrHome
Disp "BYE"`,
};
