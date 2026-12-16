// Imported IK works in native Z-up units; solve before game transforms.
export function nativeRigPose(group,solve){
 const parent=group.parent;
 if(!parent)return solve();
 parent.remove(group);
 try{
   group.updateMatrixWorld(true);
   return solve();
 }finally{
   parent.add(group);
   group.updateWorldMatrix(true,true);
 }
}
