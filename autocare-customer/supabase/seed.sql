-- LOCAL DEVELOPMENT ONLY. Do not load fictitious approved businesses into production.
do $$ declare demo_business uuid; begin
 insert into public.businesses(name,city,description,verification_status,is_published,latitude,longitude)
 values('AutoCare Demo Garage','Dar es Salaam','Development-only automotive garage','approved',true,-6.7748,39.2555)
 returning id into demo_business;
 insert into public.business_capabilities(business_id,capability) values(demo_business,'garage'),(demo_business,'parts');
 insert into public.services(business_id,name,description,base_price_minor) values
 (demo_business,'Brake Service','Inspection and brake repair',5000000),
 (demo_business,'Engine Diagnostics','Diagnostic checks',4000000),
 (demo_business,'Oil Change','Engine oil and filter replacement',3500000);
 insert into public.products(business_id,name,brand,part_number,price_minor,stock_quantity,status) values
 (demo_business,'Toyota Brake Pad Set','Demo Parts','DEMO-BP-01',12000000,20,'published'),
 (demo_business,'Engine Oil Filter','Demo Parts','DEMO-OF-01',2500000,50,'published');
end $$;
