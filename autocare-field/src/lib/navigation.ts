export function navigationUrl(destination:string,template?:string){
 if(!template)return "https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(destination);
 if(!template.startsWith("https://")||!template.includes("{destination}"))throw new Error("Navigation configuration requires an HTTPS URL with {destination}");
 return template.replaceAll("{destination}",encodeURIComponent(destination));
}
