// A failed hint must never interfere with posting or sending messages.
export async function notifyRetention(account,scope,id,chatId){
 if(!account)return;
 try{
  const token=await account.getIdToken();
  await fetch("https://iliam-payments.onrender.com/community-retention/notify",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({scope,id,...(chatId?{chatId}:{})}),keepalive:true,signal:AbortSignal.timeout(20000)});
 }catch{ /* Scheduled sweep handles missed hints. */ }
}
