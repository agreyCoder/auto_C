export type DocumentKind="identity"|"license"|"qualification"|"vehicle";
export interface FieldRoleDefinition {role:string;required_documents:DocumentKind[];requires_vehicle:boolean;enabled:boolean}
export const defaultFieldRoles:FieldRoleDefinition[]=[
 {role:"Driver",required_documents:["identity","license","vehicle"],requires_vehicle:true,enabled:true},
 {role:"Mechanic",required_documents:["identity","qualification"],requires_vehicle:false,enabled:true},
 {role:"Tow Operator",required_documents:["identity","license","vehicle"],requires_vehicle:true,enabled:true}
];
export function requiredDocuments(roles:string[],catalog:FieldRoleDefinition[]):DocumentKind[]{
 return [...new Set(roles.flatMap<DocumentKind>(role=>catalog.find(c=>c.role===role)?.required_documents??["identity"]))];
}
