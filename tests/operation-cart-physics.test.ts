import {describe, expect, test} from "bun:test";
import type {CoverBox,Vec3} from "../src/lib/game-protocol";
import {
  OPERATION_CART_COLLIDER_ID,OPERATION_CART_RIDE_HEIGHT,
  advanceOperationCartVertical,moveOperationCartHorizontal,operationCartCollider,
  operationCartPositionBlocked,operationCartTransport,syncOperationCartCollider,
} from "../src/lib/operation-physics";

const wall=(x:number,z=0):CoverBox=>({pos:[x,.75,z],size:[.15,.75,2],kind:"solid"});

describe("Operations cart physics",()=>{
  test("the cart collider is solid, rideable, and follows position without duplicates",()=>{
    const map:{cover:CoverBox[]}={cover:[]};
    const state={escortPos:[0,0,0] as Vec3,escortYaw:0};
    syncOperationCartCollider(map,state);
    expect(map.cover).toHaveLength(1);
    expect(map.cover[0].environmentId).toBe(OPERATION_CART_COLLIDER_ID);
    expect(map.cover[0].kind).toBe("solid");
    expect(map.cover[0].pos[1]+map.cover[0].size[1]).toBeCloseTo(OPERATION_CART_RIDE_HEIGHT);

    state.escortPos=[3,0,4];
    syncOperationCartCollider(map,state);
    expect(map.cover).toHaveLength(1);
    expect(map.cover[0].pos[0]).toBe(3);
    expect(map.cover[0].pos[2]).toBe(4);
  });

  test("swept movement cannot tunnel through a thin solid wall",()=>{
    const thin:CoverBox={pos:[1,.75,0],size:[.01,.75,2],kind:"solid"};
    const result=moveOperationCartHorizontal([0,0,0],0,[8,0,0],[thin],50);
    expect(result.blocked).toBe(true);
    expect(result.pos[0]).toBeLessThan(1);
    expect(result.pos[0]).toBeGreaterThan(-1);
  });

  test("the cart lands on solid support instead of falling through it",()=>{
    const platform:CoverBox={pos:[0,1,0],size:[2,.5,2],kind:"platform"};
    const result=advanceOperationCartVertical([0,3,0],0,[platform],50,0,.5);
    expect(result.pos[1]).toBeCloseTo(1.5);
    expect(result.verticalVelocity).toBe(0);
  });

  test("riders on the deck travel with the cart but ground actors do not",()=>{
    const previous={missionId:"freight_intercept",escortPos:[0,0,0] as Vec3,escortYaw:0};
    const next={missionId:"freight_intercept",escortPos:[2,0,0] as Vec3,escortYaw:0};
    const riders=operationCartTransport(previous,next,[
      {id:"rider",pos:[0,OPERATION_CART_RIDE_HEIGHT,0],alive:true},
      {id:"ground",pos:[0,0,0],alive:true},
      {id:"dead",pos:[0,OPERATION_CART_RIDE_HEIGHT,0],alive:false},
    ]);
    expect(riders).toHaveLength(1);
    expect(riders[0].id).toBe("rider");
    expect(riders[0].pos[0]).toBeCloseTo(2);
    expect(riders[0].pos[1]).toBeCloseTo(OPERATION_CART_RIDE_HEIGHT);
  });

  test("rotation cannot create a new overlap with a solid",()=>{
    const sideWall:CoverBox={pos:[1.2,.75,0],size:[.1,.75,2],kind:"solid"};
    expect(operationCartPositionBlocked([0,0,0],0,[sideWall])).toBe(false);
    expect(operationCartPositionBlocked([0,0,0],Math.PI/2,[sideWall])).toBe(true);
  });

  test("an embedded cart can move back out instead of being trapped",()=>{
    const wall:CoverBox={pos:[0,.75,0],size:[1,.75,2],kind:"solid"};
    const result=moveOperationCartHorizontal([0,0,0],0,[-2,0,0],[wall],50);
    expect(result.pos[0]).toBeLessThan(0);
  });

  test("the cart's own collider is ignored by its physics solver",()=>{
    const state={escortPos:[0,0,0] as Vec3,escortYaw:0};
    const map:{cover:CoverBox[]}={cover:[]};
    syncOperationCartCollider(map,state);
    const result=moveOperationCartHorizontal(state.escortPos,0,[1,0,0],map.cover,50);
    expect(result.blocked).toBe(false);
    expect(result.pos[0]).toBeCloseTo(1);
    expect(operationCartCollider(state)?.environmentId).toBe(OPERATION_CART_COLLIDER_ID);
  });
});
