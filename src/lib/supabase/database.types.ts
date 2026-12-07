
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": string,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"organization_id": string | null,"record_id": string | null,"table_name": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string | null,"record_id"?: string | null,"table_name": string,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string | null,"record_id"?: string | null,"table_name"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"billing_records": {
                  Row: {
                    "amount": number,"billed_on": string,"created_at": string,"created_by": string | null,"currency": string,"external_invoice_ref": string,"id": string,"is_active": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"billed_on": string,"created_at"?: string,"created_by"?: string | null,"currency": string,"external_invoice_ref": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "amount"?: number,"billed_on"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"external_invoice_ref"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_records_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_records_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "billing_records_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "billing_records_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"client_contacts": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"email": string | null,"id": string,"is_active": boolean,"is_primary": boolean,"locale": Database["public"]['Enums']["app_locale"],"name": string,"organization_id": string,"phone": string | null,"position": string | null,"receives_reports": boolean,"site_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"is_active"?: boolean,"is_primary"?: boolean,"locale"?: Database["public"]['Enums']["app_locale"],"name": string,"organization_id": string,"phone"?: string | null,"position"?: string | null,"receives_reports"?: boolean,"site_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"is_active"?: boolean,"is_primary"?: boolean,"locale"?: Database["public"]['Enums']["app_locale"],"name"?: string,"organization_id"?: string,"phone"?: string | null,"position"?: string | null,"receives_reports"?: boolean,"site_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_contacts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_contacts_organization_id_client_id_fkey"
      columns: ["organization_id","client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "client_contacts_organization_id_client_id_site_id_fkey"
      columns: ["organization_id","client_id","site_id"]
isOneToOne: false
      referencedRelation: "client_sites"
      referencedColumns: ["organization_id","client_id","id"]
    },{
      foreignKeyName: "client_contacts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"client_sites": {
                  Row: {
                    "address": string | null,"canton": string,"client_id": string,"created_at": string,"created_by": string | null,"district": string,"id": string,"is_active": boolean,"latitude": number | null,"longitude": number | null,"name": string,"organization_id": string,"province": Database["public"]['Enums']["cr_province"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"canton": string,"client_id": string,"created_at"?: string,"created_by"?: string | null,"district": string,"id"?: string,"is_active"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"name": string,"organization_id": string,"province": Database["public"]['Enums']["cr_province"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"canton"?: string,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"district"?: string,"id"?: string,"is_active"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"name"?: string,"organization_id"?: string,"province"?: Database["public"]['Enums']["cr_province"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_sites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_sites_organization_id_client_id_fkey"
      columns: ["organization_id","client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "client_sites_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "billing_email": string | null,"created_at": string,"created_by": string | null,"economic_activity_code": string | null,"id": string,"id_number": string,"id_type": Database["public"]['Enums']["id_type"],"is_active": boolean,"legal_name": string | null,"organization_id": string,"phone": string | null,"preferred_locale": Database["public"]['Enums']["app_locale"],"trade_name": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_email"?: string | null,"created_at"?: string,"created_by"?: string | null,"economic_activity_code"?: string | null,"id"?: string,"id_number": string,"id_type": Database["public"]['Enums']["id_type"],"is_active"?: boolean,"legal_name"?: string | null,"organization_id": string,"phone"?: string | null,"preferred_locale"?: Database["public"]['Enums']["app_locale"],"trade_name": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "billing_email"?: string | null,"created_at"?: string,"created_by"?: string | null,"economic_activity_code"?: string | null,"id"?: string,"id_number"?: string,"id_type"?: Database["public"]['Enums']["id_type"],"is_active"?: boolean,"legal_name"?: string | null,"organization_id"?: string,"phone"?: string | null,"preferred_locale"?: Database["public"]['Enums']["app_locale"],"trade_name"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"complaint_events": {
                  Row: {
                    "actor_id": string,"complaint_id": string,"created_at": string,"created_by": string | null,"from_status": Database["public"]['Enums']["complaint_status"] | null,"id": string,"is_active": boolean,"note": string | null,"organization_id": string,"to_status": Database["public"]['Enums']["complaint_status"] | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string,"complaint_id": string,"created_at"?: string,"created_by"?: string | null,"from_status"?: Database["public"]['Enums']["complaint_status"] | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"organization_id": string,"to_status"?: Database["public"]['Enums']["complaint_status"] | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "actor_id"?: string,"complaint_id"?: string,"created_at"?: string,"created_by"?: string | null,"from_status"?: Database["public"]['Enums']["complaint_status"] | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"organization_id"?: string,"to_status"?: Database["public"]['Enums']["complaint_status"] | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "complaint_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaint_events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaint_events_organization_id_complaint_id_fkey"
      columns: ["organization_id","complaint_id"]
isOneToOne: false
      referencedRelation: "service_complaints"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "complaint_events_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"component_replacements": {
                  Row: {
                    "component_id": string,"created_at": string,"created_by": string | null,"evidence_path": string | null,"id": string,"is_active": boolean,"organization_id": string,"reason": string,"replaced_by": string | null,"replaced_on": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "component_id": string,"created_at"?: string,"created_by"?: string | null,"evidence_path"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"reason": string,"replaced_by"?: string | null,"replaced_on": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "component_id"?: string,"created_at"?: string,"created_by"?: string | null,"evidence_path"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"reason"?: string,"replaced_by"?: string | null,"replaced_on"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "component_replacements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "component_replacements_organization_id_component_id_fkey"
      columns: ["organization_id","component_id"]
isOneToOne: false
      referencedRelation: "equipment_components"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "component_replacements_replaced_by_fkey"
      columns: ["replaced_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "component_replacements_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"component_templates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"default_life_years": number | null,"equipment_type_id": string,"id": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"default_life_years"?: number | null,"equipment_type_id": string,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"default_life_years"?: number | null,"equipment_type_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "component_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "component_templates_organization_id_equipment_type_id_fkey"
      columns: ["organization_id","equipment_type_id"]
isOneToOne: false
      referencedRelation: "equipment_types"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "component_templates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"control_points": {
                  Row: {
                    "created_at": string,"created_by": string | null,"data_type": Database["public"]['Enums']["control_data_type"],"id": string,"is_active": boolean,"max_value": number | null,"min_value": number | null,"name": string,"options": Json | null,"organization_id": string,"unit": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"data_type": Database["public"]['Enums']["control_data_type"],"id"?: string,"is_active"?: boolean,"max_value"?: number | null,"min_value"?: number | null,"name": string,"options"?: Json | null,"organization_id": string,"unit"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"data_type"?: Database["public"]['Enums']["control_data_type"],"id"?: string,"is_active"?: boolean,"max_value"?: number | null,"min_value"?: number | null,"name"?: string,"options"?: Json | null,"organization_id"?: string,"unit"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "control_points_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "control_points_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "control_points_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment": {
                  Row: {
                    "brand": string | null,"client_id": string,"created_at": string,"created_by": string | null,"equipment_type_id": string,"id": string,"installed_on": string | null,"internal_code": string,"is_active": boolean,"last_maintenance_on": string | null,"location_detail": string | null,"model": string | null,"organization_id": string,"preventive_frequency_days": number | null,"serial_number": string | null,"site_id": string,"status": Database["public"]['Enums']["equipment_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"equipment_type_id": string,"id"?: string,"installed_on"?: string | null,"internal_code": string,"is_active"?: boolean,"last_maintenance_on"?: string | null,"location_detail"?: string | null,"model"?: string | null,"organization_id": string,"preventive_frequency_days"?: number | null,"serial_number"?: string | null,"site_id": string,"status"?: Database["public"]['Enums']["equipment_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "brand"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"equipment_type_id"?: string,"id"?: string,"installed_on"?: string | null,"internal_code"?: string,"is_active"?: boolean,"last_maintenance_on"?: string | null,"location_detail"?: string | null,"model"?: string | null,"organization_id"?: string,"preventive_frequency_days"?: number | null,"serial_number"?: string | null,"site_id"?: string,"status"?: Database["public"]['Enums']["equipment_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_organization_id_client_id_site_id_fkey"
      columns: ["organization_id","client_id","site_id"]
isOneToOne: false
      referencedRelation: "client_sites"
      referencedColumns: ["organization_id","client_id","id"]
    },{
      foreignKeyName: "equipment_organization_id_equipment_type_id_fkey"
      columns: ["organization_id","equipment_type_id"]
isOneToOne: false
      referencedRelation: "equipment_types"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_attributes": {
                  Row: {
                    "control_point_id": string,"created_at": string,"created_by": string | null,"equipment_id": string,"id": string,"is_active": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "control_point_id": string,"created_at"?: string,"created_by"?: string | null,"equipment_id": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"value": string
                  }
                  Update: {
                    "control_point_id"?: string,"created_at"?: string,"created_by"?: string | null,"equipment_id"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_attributes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_attributes_organization_id_control_point_id_fkey"
      columns: ["organization_id","control_point_id"]
isOneToOne: false
      referencedRelation: "control_points"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_attributes_organization_id_equipment_id_fkey"
      columns: ["organization_id","equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_attributes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_components": {
                  Row: {
                    "component_template_id": string | null,"created_at": string,"created_by": string | null,"cycle": number,"equipment_id": string,"expected_life_years": number | null,"id": string,"installed_on": string | null,"is_active": boolean,"life_reference_date": string | null,"life_source": Database["public"]['Enums']["life_source"] | null,"manufacturer": string | null,"model": string | null,"name": string,"organization_id": string,"replaced_at": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "component_template_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cycle"?: number,"equipment_id": string,"expected_life_years"?: number | null,"id"?: string,"installed_on"?: string | null,"is_active"?: boolean,"life_reference_date"?: string | null,"life_source"?: Database["public"]['Enums']["life_source"] | null,"manufacturer"?: string | null,"model"?: string | null,"name": string,"organization_id": string,"replaced_at"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "component_template_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cycle"?: number,"equipment_id"?: string,"expected_life_years"?: number | null,"id"?: string,"installed_on"?: string | null,"is_active"?: boolean,"life_reference_date"?: string | null,"life_source"?: Database["public"]['Enums']["life_source"] | null,"manufacturer"?: string | null,"model"?: string | null,"name"?: string,"organization_id"?: string,"replaced_at"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_components_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_components_organization_id_component_template_id_fkey"
      columns: ["organization_id","component_template_id"]
isOneToOne: false
      referencedRelation: "component_templates"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_components_organization_id_equipment_id_fkey"
      columns: ["organization_id","equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_components_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_type_control_points": {
                  Row: {
                    "control_point_id": string,"created_at": string,"created_by": string | null,"equipment_type_id": string,"id": string,"is_active": boolean,"is_nameplate": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "control_point_id": string,"created_at"?: string,"created_by"?: string | null,"equipment_type_id": string,"id"?: string,"is_active"?: boolean,"is_nameplate"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "control_point_id"?: string,"created_at"?: string,"created_by"?: string | null,"equipment_type_id"?: string,"id"?: string,"is_active"?: boolean,"is_nameplate"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_type_control_points_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_type_control_points_organization_id_control_poin_fkey"
      columns: ["organization_id","control_point_id"]
isOneToOne: false
      referencedRelation: "control_points"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_type_control_points_organization_id_equipment_ty_fkey"
      columns: ["organization_id","equipment_type_id"]
isOneToOne: false
      referencedRelation: "equipment_types"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "equipment_type_control_points_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_types": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_types_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_types_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_types_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_categories_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_categories_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_receipts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expense_id": string,"id": string,"is_active": boolean,"organization_id": string,"storage_path": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expense_id": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"storage_path": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expense_id"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"storage_path"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_receipts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_receipts_organization_id_expense_id_fkey"
      columns: ["organization_id","expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "expense_receipts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_reviews": {
                  Row: {
                    "created_at": string,"created_by": string | null,"decision": string,"expense_id": string,"id": string,"is_active": boolean,"organization_id": string,"reason": string | null,"reviewed_at": string,"reviewer_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"decision": string,"expense_id": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"reason"?: string | null,"reviewed_at"?: string,"reviewer_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"decision"?: string,"expense_id"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"reason"?: string | null,"reviewed_at"?: string,"reviewer_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_reviews_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_reviews_organization_id_expense_id_fkey"
      columns: ["organization_id","expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "expense_reviews_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_reviews_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"billable": boolean,"category_id": string,"client_request_id": string,"created_at": string,"created_by": string | null,"currency": string,"id": string,"is_active": boolean,"notes": string | null,"organization_id": string,"reimbursable": boolean,"spent_on": string,"status": Database["public"]['Enums']["expense_status"],"submitted_by": string,"updated_at": string,"updated_by": string | null,"vendor": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"billable"?: boolean,"category_id": string,"client_request_id": string,"created_at"?: string,"created_by"?: string | null,"currency": string,"id"?: string,"is_active"?: boolean,"notes"?: string | null,"organization_id": string,"reimbursable"?: boolean,"spent_on": string,"status"?: Database["public"]['Enums']["expense_status"],"submitted_by"?: string,"updated_at"?: string,"updated_by"?: string | null,"vendor"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "amount"?: number,"billable"?: boolean,"category_id"?: string,"client_request_id"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"is_active"?: boolean,"notes"?: string | null,"organization_id"?: string,"reimbursable"?: boolean,"spent_on"?: string,"status"?: Database["public"]['Enums']["expense_status"],"submitted_by"?: string,"updated_at"?: string,"updated_by"?: string | null,"vendor"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_organization_id_category_id_fkey"
      columns: ["organization_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "expenses_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "expenses_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "expenses_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fault_reports": {
                  Row: {
                    "client_id": string,"converted_work_order_id": string | null,"created_at": string,"created_by": string | null,"description": string,"equipment_id": string | null,"id": string,"is_active": boolean,"organization_id": string,"photo_paths": (string)[],"reported_by": string,"site_id": string,"status": string,"updated_at": string,"updated_by": string | null,"urgency": Database["public"]['Enums']["urgency"]
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"converted_work_order_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description": string,"equipment_id"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"photo_paths"?: (string)[],"reported_by"?: string,"site_id": string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"urgency"?: Database["public"]['Enums']["urgency"]
                  }
                  Update: {
                    "client_id"?: string,"converted_work_order_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"equipment_id"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"photo_paths"?: (string)[],"reported_by"?: string,"site_id"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"urgency"?: Database["public"]['Enums']["urgency"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "fault_reports_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fault_reports_organization_id_client_id_site_id_fkey"
      columns: ["organization_id","client_id","site_id"]
isOneToOne: false
      referencedRelation: "client_sites"
      referencedColumns: ["organization_id","client_id","id"]
    },{
      foreignKeyName: "fault_reports_organization_id_converted_work_order_id_fkey"
      columns: ["organization_id","converted_work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "fault_reports_organization_id_converted_work_order_id_fkey"
      columns: ["organization_id","converted_work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "fault_reports_organization_id_equipment_id_fkey"
      columns: ["organization_id","equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "fault_reports_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fault_reports_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"email": string,"expires_at": string,"id": string,"is_active": boolean,"organization_id": string,"role_ids": (string)[],"token_hash": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email": string,"expires_at"?: string,"id"?: string,"is_active"?: boolean,"organization_id": string,"role_ids": (string)[],"token_hash": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"role_ids"?: (string)[],"token_hash"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_template_steps": {
                  Row: {
                    "control_point_id": string,"created_at": string,"created_by": string | null,"id": string,"instruction": string,"is_active": boolean,"is_required": boolean,"organization_id": string,"position": number,"requires_photo": boolean,"template_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "control_point_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction": string,"is_active"?: boolean,"is_required"?: boolean,"organization_id": string,"position": number,"requires_photo"?: boolean,"template_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "control_point_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction"?: string,"is_active"?: boolean,"is_required"?: boolean,"organization_id"?: string,"position"?: number,"requires_photo"?: boolean,"template_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_template_steps_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_template_steps_organization_id_control_point_i_fkey"
      columns: ["organization_id","control_point_id"]
isOneToOne: false
      referencedRelation: "control_points"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "maintenance_template_steps_organization_id_template_id_fkey"
      columns: ["organization_id","template_id"]
isOneToOne: false
      referencedRelation: "maintenance_templates"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "maintenance_template_steps_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_templates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"equipment_type_id": string,"family_id": string,"id": string,"is_active": boolean,"name": string,"organization_id": string,"status": Database["public"]['Enums']["template_status"],"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"equipment_type_id": string,"family_id"?: string,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"status"?: Database["public"]['Enums']["template_status"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"equipment_type_id"?: string,"family_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"status"?: Database["public"]['Enums']["template_status"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_templates_organization_id_equipment_type_id_fkey"
      columns: ["organization_id","equipment_type_id"]
isOneToOne: false
      referencedRelation: "equipment_types"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "maintenance_templates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "channel": string,"created_at": string,"created_by": string | null,"delivery_attempts": number,"delivery_status": string,"id": string,"is_active": boolean,"organization_id": string,"payload": NonNullable<Json>,"read_at": string | null,"reference_id": string | null,"reference_table": string | null,"type": string,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"created_at"?: string,"created_by"?: string | null,"delivery_attempts"?: number,"delivery_status"?: string,"id"?: string,"is_active"?: boolean,"organization_id": string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"reference_id"?: string | null,"reference_table"?: string | null,"type": string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"created_by"?: string | null,"delivery_attempts"?: number,"delivery_status"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"reference_id"?: string | null,"reference_table"?: string | null,"type"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"org_counters": {
                  Row: {
                    "kind": string,"last_value": number,"organization_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"last_value"?: number,"organization_id": string,"year": number
                  }
                  Update: {
                    "kind"?: string,"last_value"?: number,"organization_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_counters_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_memberships": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"organization_id": string,"status": Database["public"]['Enums']["membership_status"],"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_memberships_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_memberships_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "allow_example_procedures": boolean,"complaint_target_hours": number,"created_at": string,"created_by": string | null,"default_currency": string,"email_from_address": string | null,"email_from_name": string | null,"email_reply_to": string | null,"gps_policy": Database["public"]['Enums']["gps_policy"],"id": string,"is_active": boolean,"legal_name": string | null,"lifespan_critical_pct": number,"lifespan_warn_pct": number,"logo_path": string | null,"name": string,"notify_management_on_fault_report": boolean,"plan": string,"preventive_lookahead_days": number,"slug": string,"tax_id": string | null,"tax_rate": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_example_procedures"?: boolean,"complaint_target_hours"?: number,"created_at"?: string,"created_by"?: string | null,"default_currency"?: string,"email_from_address"?: string | null,"email_from_name"?: string | null,"email_reply_to"?: string | null,"gps_policy"?: Database["public"]['Enums']["gps_policy"],"id"?: string,"is_active"?: boolean,"legal_name"?: string | null,"lifespan_critical_pct"?: number,"lifespan_warn_pct"?: number,"logo_path"?: string | null,"name": string,"notify_management_on_fault_report"?: boolean,"plan"?: string,"preventive_lookahead_days"?: number,"slug": string,"tax_id"?: string | null,"tax_rate"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "allow_example_procedures"?: boolean,"complaint_target_hours"?: number,"created_at"?: string,"created_by"?: string | null,"default_currency"?: string,"email_from_address"?: string | null,"email_from_name"?: string | null,"email_reply_to"?: string | null,"gps_policy"?: Database["public"]['Enums']["gps_policy"],"id"?: string,"is_active"?: boolean,"legal_name"?: string | null,"lifespan_critical_pct"?: number,"lifespan_warn_pct"?: number,"logo_path"?: string | null,"name"?: string,"notify_management_on_fault_report"?: boolean,"plan"?: string,"preventive_lookahead_days"?: number,"slug"?: string,"tax_id"?: string | null,"tax_rate"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organizations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organizations_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"part_costs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"organization_id": string,"part_id": string,"unit_cost": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"part_id": string,"unit_cost": number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"part_id"?: string,"unit_cost"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "part_costs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "part_costs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "part_costs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"parts": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"currency": string,"id": string,"is_active": boolean,"name": string,"organization_id": string,"sale_price": number,"unit": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"sale_price": number,"unit"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"sale_price"?: number,"unit"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "parts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "code": string,"description": string,"scope": Database["public"]['Enums']["user_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string,"scope": Database["public"]['Enums']["user_type"]
                  }
                  Update: {
                    "code"?: string,"description"?: string,"scope"?: Database["public"]['Enums']["user_type"]
                  }
                  Relationships: [
                    
                  ]
                },"preventive_suggestions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"due_on": string,"equipment_id": string,"id": string,"is_active": boolean,"organization_id": string,"source": string,"status": string,"updated_at": string,"updated_by": string | null,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"due_on": string,"equipment_id": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"source"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"due_on"?: string,"equipment_id"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"source"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "preventive_suggestions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "preventive_suggestions_organization_id_equipment_id_fkey"
      columns: ["organization_id","equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "preventive_suggestions_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "preventive_suggestions_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "preventive_suggestions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "client_id": string | null,"created_at": string,"created_by": string | null,"email": string,"full_name": string,"gps_consent_at": string | null,"id": string,"is_active": boolean,"is_platform_admin": boolean,"last_sign_in_at": string | null,"locale": Database["public"]['Enums']["app_locale"],"phone": string | null,"updated_at": string,"updated_by": string | null,"user_type": Database["public"]['Enums']["user_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email": string,"full_name"?: string,"gps_consent_at"?: string | null,"id": string,"is_active"?: boolean,"is_platform_admin"?: boolean,"last_sign_in_at"?: string | null,"locale"?: Database["public"]['Enums']["app_locale"],"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_type"?: Database["public"]['Enums']["user_type"]
                  }
                  Update: {
                    "client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"full_name"?: string,"gps_consent_at"?: string | null,"id"?: string,"is_active"?: boolean,"is_platform_admin"?: boolean,"last_sign_in_at"?: string | null,"locale"?: Database["public"]['Enums']["app_locale"],"phone"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_type"?: Database["public"]['Enums']["user_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_client_fk"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_approvals": {
                  Row: {
                    "client_user_id": string,"comment": string | null,"created_at": string,"created_by": string | null,"decided_at": string,"decision": string,"id": string,"is_active": boolean,"organization_id": string,"quote_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_user_id"?: string,"comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string,"decision": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"quote_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "client_user_id"?: string,"comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string,"decision"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"quote_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_approvals_client_user_id_fkey"
      columns: ["client_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_approvals_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_approvals_organization_id_quote_id_fkey"
      columns: ["organization_id","quote_id"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "quote_approvals_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_items": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string,"id": string,"is_active": boolean,"is_tax_exempt": boolean,"kind": string,"organization_id": string,"part_id": string | null,"quantity": number,"quote_id": string,"unit_price": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description": string,"id"?: string,"is_active"?: boolean,"is_tax_exempt"?: boolean,"kind": string,"organization_id": string,"part_id"?: string | null,"quantity": number,"quote_id": string,"unit_price": number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"is_active"?: boolean,"is_tax_exempt"?: boolean,"kind"?: string,"organization_id"?: string,"part_id"?: string | null,"quantity"?: number,"quote_id"?: string,"unit_price"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_items_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "quote_items_organization_id_quote_id_fkey"
      columns: ["organization_id","quote_id"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "quote_items_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"quotes": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"currency": string,"description": string,"equipment_id": string | null,"id": string,"is_active": boolean,"number": string,"organization_id": string,"pdf_path": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["quote_status"],"subtotal": number,"tax": number,"total": number,"updated_at": string,"updated_by": string | null,"valid_until": string,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"currency": string,"description": string,"equipment_id"?: string | null,"id"?: string,"is_active"?: boolean,"number": string,"organization_id": string,"pdf_path"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["quote_status"],"subtotal"?: number,"tax"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null,"valid_until": string,"work_order_id"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string,"equipment_id"?: string | null,"id"?: string,"is_active"?: boolean,"number"?: string,"organization_id"?: string,"pdf_path"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["quote_status"],"subtotal"?: number,"tax"?: number,"total"?: number,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_organization_id_client_id_fkey"
      columns: ["organization_id","client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "quotes_organization_id_equipment_id_fkey"
      columns: ["organization_id","equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "quotes_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "quotes_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "quotes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_permissions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"organization_id": string,"permission_code": string,"role_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"permission_code": string,"role_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"permission_code"?: string,"role_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_organization_id_role_id_fkey"
      columns: ["organization_id","role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "role_permissions_permission_code_fkey"
      columns: ["permission_code"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "role_permissions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"is_system": boolean,"name": string,"organization_id": string,"scope": Database["public"]['Enums']["user_type"],"system_key": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name": string,"organization_id": string,"scope": Database["public"]['Enums']["user_type"],"system_key"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_system"?: boolean,"name"?: string,"organization_id"?: string,"scope"?: Database["public"]['Enums']["user_type"],"system_key"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"safety_procedure_steps": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"instruction": string,"is_active": boolean,"is_critical": boolean,"kind": Database["public"]['Enums']["safety_step_kind"],"organization_id": string,"position": number,"requires_evidence": boolean,"response_type": Database["public"]['Enums']["safety_response_type"],"updated_at": string,"updated_by": string | null,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction": string,"is_active"?: boolean,"is_critical"?: boolean,"kind": Database["public"]['Enums']["safety_step_kind"],"organization_id": string,"position": number,"requires_evidence"?: boolean,"response_type"?: Database["public"]['Enums']["safety_response_type"],"updated_at"?: string,"updated_by"?: string | null,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction"?: string,"is_active"?: boolean,"is_critical"?: boolean,"kind"?: Database["public"]['Enums']["safety_step_kind"],"organization_id"?: string,"position"?: number,"requires_evidence"?: boolean,"response_type"?: Database["public"]['Enums']["safety_response_type"],"updated_at"?: string,"updated_by"?: string | null,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "safety_procedure_steps_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "safety_procedure_steps_organization_id_version_id_fkey"
      columns: ["organization_id","version_id"]
isOneToOne: false
      referencedRelation: "safety_procedure_versions"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "safety_procedure_steps_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"safety_procedure_templates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"equipment_type_id": string | null,"id": string,"is_active": boolean,"maintenance_kind": Database["public"]['Enums']["maintenance_kind"],"name": string,"organization_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"equipment_type_id"?: string | null,"id"?: string,"is_active"?: boolean,"maintenance_kind"?: Database["public"]['Enums']["maintenance_kind"],"name": string,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"equipment_type_id"?: string | null,"id"?: string,"is_active"?: boolean,"maintenance_kind"?: Database["public"]['Enums']["maintenance_kind"],"name"?: string,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "safety_procedure_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "safety_procedure_templates_organization_id_equipment_type__fkey"
      columns: ["organization_id","equipment_type_id"]
isOneToOne: false
      referencedRelation: "equipment_types"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "safety_procedure_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "safety_procedure_templates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"safety_procedure_versions": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"created_by": string | null,"declared_risks": (Database["public"]['Enums']["risk_kind"])[],"id": string,"is_active": boolean,"is_example": boolean,"organization_id": string,"status": Database["public"]['Enums']["safety_version_status"],"template_id": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"declared_risks"?: (Database["public"]['Enums']["risk_kind"])[],"id"?: string,"is_active"?: boolean,"is_example"?: boolean,"organization_id": string,"status"?: Database["public"]['Enums']["safety_version_status"],"template_id": string,"updated_at"?: string,"updated_by"?: string | null,"version": number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"declared_risks"?: (Database["public"]['Enums']["risk_kind"])[],"id"?: string,"is_active"?: boolean,"is_example"?: boolean,"organization_id"?: string,"status"?: Database["public"]['Enums']["safety_version_status"],"template_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "safety_procedure_versions_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "safety_procedure_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "safety_procedure_versions_organization_id_template_id_fkey"
      columns: ["organization_id","template_id"]
isOneToOne: false
      referencedRelation: "safety_procedure_templates"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "safety_procedure_versions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"service_complaints": {
                  Row: {
                    "assigned_to": string | null,"attachment_paths": (string)[],"category": string,"client_id": string,"created_at": string,"created_by": string | null,"description": string,"due_at": string,"folio": string,"id": string,"is_active": boolean,"organization_id": string,"status": Database["public"]['Enums']["complaint_status"],"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"attachment_paths"?: (string)[],"category": string,"client_id": string,"created_at"?: string,"created_by"?: string | null,"description": string,"due_at": string,"folio": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"status"?: Database["public"]['Enums']["complaint_status"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "assigned_to"?: string | null,"attachment_paths"?: (string)[],"category"?: string,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"due_at"?: string,"folio"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"status"?: Database["public"]['Enums']["complaint_status"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_complaints_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_complaints_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_complaints_organization_id_client_id_fkey"
      columns: ["organization_id","client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "service_complaints_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "service_complaints_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "service_complaints_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"service_ratings": {
                  Row: {
                    "client_user_id": string,"comment": string | null,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"organization_id": string,"score": number,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_user_id"?: string,"comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"score": number,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "client_user_id"?: string,"comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"score"?: number,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_ratings_client_user_id_fkey"
      columns: ["client_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_ratings_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_ratings_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "service_ratings_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "service_ratings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_cost_rates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"hourly_cost": number,"id": string,"is_active": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"hourly_cost": number,"id"?: string,"is_active"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"hourly_cost"?: number,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_cost_rates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_cost_rates_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: true
      referencedRelation: "organization_memberships"
      referencedColumns: ["organization_id","user_id"]
    },{
      foreignKeyName: "user_cost_rates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"organization_id": string,"role_id": string,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"role_id": string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"role_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_organization_id_role_id_fkey"
      columns: ["organization_id","role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "user_roles_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: false
      referencedRelation: "organization_memberships"
      referencedColumns: ["organization_id","user_id"]
    },{
      foreignKeyName: "user_roles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_authorizations": {
                  Row: {
                    "accepted_text": string,"authorized_at": string,"client_actor_name": string,"client_user_id": string | null,"created_at": string,"created_by": string | null,"evidence_path": string | null,"id": string,"is_active": boolean,"is_energized_work": boolean,"organization_id": string,"qualified_authorizer_name": string | null,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_text": string,"authorized_at": string,"client_actor_name": string,"client_user_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"evidence_path"?: string | null,"id"?: string,"is_active"?: boolean,"is_energized_work"?: boolean,"organization_id": string,"qualified_authorizer_name"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "accepted_text"?: string,"authorized_at"?: string,"client_actor_name"?: string,"client_user_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"evidence_path"?: string | null,"id"?: string,"is_active"?: boolean,"is_energized_work"?: boolean,"organization_id"?: string,"qualified_authorizer_name"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_authorizations_client_user_id_fkey"
      columns: ["client_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_authorizations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_authorizations_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_authorizations_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_authorizations_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_activities": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string,"id": string,"is_active": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_activities_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_activities_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_activities_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_activities_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_assignments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"is_lead": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"user_id": string,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_lead"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_lead"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_assignments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_assignments_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: false
      referencedRelation: "organization_memberships"
      referencedColumns: ["organization_id","user_id"]
    },{
      foreignKeyName: "work_order_assignments_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_assignments_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_assignments_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_checklist_steps": {
                  Row: {
                    "control_point_id": string | null,"cp_data_type": Database["public"]['Enums']["control_data_type"],"cp_max": number | null,"cp_min": number | null,"cp_name": string,"cp_options": Json | null,"cp_unit": string | null,"created_at": string,"created_by": string | null,"id": string,"instruction": string,"is_active": boolean,"is_required": boolean,"organization_id": string,"position": number,"requires_photo": boolean,"updated_at": string,"updated_by": string | null,"work_order_equipment_id": string,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "control_point_id"?: string | null,"cp_data_type": Database["public"]['Enums']["control_data_type"],"cp_max"?: number | null,"cp_min"?: number | null,"cp_name": string,"cp_options"?: Json | null,"cp_unit"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction": string,"is_active"?: boolean,"is_required": boolean,"organization_id": string,"position": number,"requires_photo": boolean,"updated_at"?: string,"updated_by"?: string | null,"work_order_equipment_id": string,"work_order_id": string
                  }
                  Update: {
                    "control_point_id"?: string | null,"cp_data_type"?: Database["public"]['Enums']["control_data_type"],"cp_max"?: number | null,"cp_min"?: number | null,"cp_name"?: string,"cp_options"?: Json | null,"cp_unit"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction"?: string,"is_active"?: boolean,"is_required"?: boolean,"organization_id"?: string,"position"?: number,"requires_photo"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"work_order_equipment_id"?: string,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_checklist_steps_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_checklist_steps_organization_id_work_order_equi_fkey"
      columns: ["organization_id","work_order_equipment_id"]
isOneToOne: false
      referencedRelation: "work_order_equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_checklist_steps_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_checklist_steps_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_checklist_steps_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_equipment": {
                  Row: {
                    "created_at": string,"created_by": string | null,"equipment_id": string,"id": string,"is_active": boolean,"maintenance_template_version_id": string | null,"organization_id": string,"status": Database["public"]['Enums']["woe_status"],"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"equipment_id": string,"id"?: string,"is_active"?: boolean,"maintenance_template_version_id"?: string | null,"organization_id": string,"status"?: Database["public"]['Enums']["woe_status"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"equipment_id"?: string,"id"?: string,"is_active"?: boolean,"maintenance_template_version_id"?: string | null,"organization_id"?: string,"status"?: Database["public"]['Enums']["woe_status"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_equipment_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_equipment_organization_id_equipment_id_fkey"
      columns: ["organization_id","equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_equipment_organization_id_maintenance_template__fkey"
      columns: ["organization_id","maintenance_template_version_id"]
isOneToOne: false
      referencedRelation: "maintenance_templates"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_equipment_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_equipment_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_equipment_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_labor": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hours": number,"id": string,"is_active": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"user_id": string,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hours": number,"id"?: string,"is_active"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hours"?: number,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_labor_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_labor_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_labor_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_labor_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_labor_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_labor_costs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hourly_cost_at_time": number,"id": string,"is_active": boolean,"organization_id": string,"updated_at": string,"updated_by": string | null,"work_order_labor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hourly_cost_at_time": number,"id"?: string,"is_active"?: boolean,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null,"work_order_labor_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hourly_cost_at_time"?: number,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_labor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_labor_costs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_labor_costs_organization_id_work_order_labor_id_fkey"
      columns: ["organization_id","work_order_labor_id"]
isOneToOne: false
      referencedRelation: "work_order_labor"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_labor_costs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_part_costs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"organization_id": string,"unit_cost_at_time": number,"updated_at": string,"updated_by": string | null,"work_order_part_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"unit_cost_at_time": number,"updated_at"?: string,"updated_by"?: string | null,"work_order_part_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"unit_cost_at_time"?: number,"updated_at"?: string,"updated_by"?: string | null,"work_order_part_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_part_costs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_part_costs_organization_id_work_order_part_id_fkey"
      columns: ["organization_id","work_order_part_id"]
isOneToOne: false
      referencedRelation: "work_order_parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_part_costs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_parts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"id": string,"is_active": boolean,"organization_id": string,"part_id": string,"quantity": number,"unit_price_at_time": number,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency": string,"id"?: string,"is_active"?: boolean,"organization_id": string,"part_id": string,"quantity": number,"unit_price_at_time": number,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"part_id"?: string,"quantity"?: number,"unit_price_at_time"?: number,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_parts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_parts_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_parts_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_parts_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_parts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_photos": {
                  Row: {
                    "accuracy_m": number | null,"created_at": string,"created_by": string | null,"description": string | null,"gps_status": Database["public"]['Enums']["gps_status"],"id": string,"is_active": boolean,"latitude": number | null,"longitude": number | null,"moment": Database["public"]['Enums']["photo_moment"],"organization_id": string,"step_id": string | null,"storage_path": string,"taken_at": string,"taken_by": string,"updated_at": string,"updated_by": string | null,"work_order_equipment_id": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"gps_status": Database["public"]['Enums']["gps_status"],"id"?: string,"is_active"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"moment": Database["public"]['Enums']["photo_moment"],"organization_id": string,"step_id"?: string | null,"storage_path": string,"taken_at"?: string,"taken_by"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_equipment_id"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"gps_status"?: Database["public"]['Enums']["gps_status"],"id"?: string,"is_active"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"moment"?: Database["public"]['Enums']["photo_moment"],"organization_id"?: string,"step_id"?: string | null,"storage_path"?: string,"taken_at"?: string,"taken_by"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_equipment_id"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_photos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_photos_organization_id_step_id_fkey"
      columns: ["organization_id","step_id"]
isOneToOne: false
      referencedRelation: "work_order_checklist_steps"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_photos_organization_id_work_order_equipment_id_fkey"
      columns: ["organization_id","work_order_equipment_id"]
isOneToOne: false
      referencedRelation: "work_order_equipment"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_photos_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_photos_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_photos_taken_by_fkey"
      columns: ["taken_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_photos_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_reports": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"kind": string,"locale": Database["public"]['Enums']["app_locale"],"organization_id": string,"storage_path": string,"updated_at": string,"updated_by": string | null,"version": number,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"kind": string,"locale": Database["public"]['Enums']["app_locale"],"organization_id": string,"storage_path": string,"updated_at"?: string,"updated_by"?: string | null,"version": number,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"locale"?: Database["public"]['Enums']["app_locale"],"organization_id"?: string,"storage_path"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_reports_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_reports_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_reports_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_reports_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_results": {
                  Row: {
                    "comment": string | null,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"is_out_of_range": boolean,"organization_id": string,"recorded_at": string,"recorded_by": string,"step_id": string,"updated_at": string,"updated_by": string | null,"value_boolean": boolean | null,"value_number": number | null,"value_text": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_out_of_range"?: boolean,"organization_id": string,"recorded_at"?: string,"recorded_by"?: string,"step_id": string,"updated_at"?: string,"updated_by"?: string | null,"value_boolean"?: boolean | null,"value_number"?: number | null,"value_text"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"is_out_of_range"?: boolean,"organization_id"?: string,"recorded_at"?: string,"recorded_by"?: string,"step_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"value_boolean"?: boolean | null,"value_number"?: number | null,"value_text"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_results_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_results_organization_id_step_id_fkey"
      columns: ["organization_id","step_id"]
isOneToOne: false
      referencedRelation: "work_order_checklist_steps"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_results_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_results_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_results_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_results_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_safety_results": {
                  Row: {
                    "created_at": string,"created_by": string | null,"evidence_path": string | null,"id": string,"is_active": boolean,"organization_id": string,"responded_at": string,"response": string,"responsible_id": string,"safety_step_id": string,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"evidence_path"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"responded_at"?: string,"response": string,"responsible_id"?: string,"safety_step_id": string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"evidence_path"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"responded_at"?: string,"response"?: string,"responsible_id"?: string,"safety_step_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_safety_results_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_safety_results_organization_id_safety_step_id_fkey"
      columns: ["organization_id","safety_step_id"]
isOneToOne: false
      referencedRelation: "work_order_safety_steps"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_safety_results_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_safety_results_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_safety_results_responsible_id_fkey"
      columns: ["responsible_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_safety_results_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_safety_steps": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"instruction": string,"is_active": boolean,"is_critical": boolean,"kind": Database["public"]['Enums']["safety_step_kind"],"organization_id": string,"position": number,"requires_evidence": boolean,"response_type": Database["public"]['Enums']["safety_response_type"],"safety_version_id": string,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction": string,"is_active"?: boolean,"is_critical": boolean,"kind": Database["public"]['Enums']["safety_step_kind"],"organization_id": string,"position": number,"requires_evidence": boolean,"response_type": Database["public"]['Enums']["safety_response_type"],"safety_version_id": string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"instruction"?: string,"is_active"?: boolean,"is_critical"?: boolean,"kind"?: Database["public"]['Enums']["safety_step_kind"],"organization_id"?: string,"position"?: number,"requires_evidence"?: boolean,"response_type"?: Database["public"]['Enums']["safety_response_type"],"safety_version_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_safety_steps_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_safety_steps_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_safety_steps_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_safety_steps_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_status_history": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_status": Database["public"]['Enums']["order_status"] | null,"id": string,"is_active": boolean,"note": string | null,"organization_id": string,"to_status": Database["public"]['Enums']["order_status"],"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"organization_id": string,"to_status": Database["public"]['Enums']["order_status"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"organization_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_status_history_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_status_history_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_status_history_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_status_history_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_stops": {
                  Row: {
                    "created_at": string,"created_by": string | null,"escalated_to": string | null,"id": string,"is_active": boolean,"organization_id": string,"reason": string,"resumed_at": string | null,"stopped_at": string,"unsafe_condition": string | null,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"escalated_to"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"reason": string,"resumed_at"?: string | null,"stopped_at"?: string,"unsafe_condition"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"escalated_to"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"reason"?: string,"resumed_at"?: string | null,"stopped_at"?: string,"unsafe_condition"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_stops_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_stops_escalated_to_fkey"
      columns: ["escalated_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_stops_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_order_stops_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_stops_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_orders": {
                  Row: {
                    "authorization_id": string | null,"cancel_reason": string | null,"client_id": string,"created_at": string,"created_by": string | null,"fault_report_id": string | null,"finished_at": string | null,"general_notes": string | null,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["order_kind"],"number": string,"organization_id": string,"priority": Database["public"]['Enums']["order_priority"],"quote_id": string | null,"reason": string | null,"report_pdf_path": string | null,"safety_version_id": string | null,"scheduled_at": string | null,"site_id": string,"started_at": string | null,"status": Database["public"]['Enums']["order_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "authorization_id"?: string | null,"cancel_reason"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"fault_report_id"?: string | null,"finished_at"?: string | null,"general_notes"?: string | null,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["order_kind"],"number": string,"organization_id": string,"priority"?: Database["public"]['Enums']["order_priority"],"quote_id"?: string | null,"reason"?: string | null,"report_pdf_path"?: string | null,"safety_version_id"?: string | null,"scheduled_at"?: string | null,"site_id": string,"started_at"?: string | null,"status": Database["public"]['Enums']["order_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "authorization_id"?: string | null,"cancel_reason"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"fault_report_id"?: string | null,"finished_at"?: string | null,"general_notes"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["order_kind"],"number"?: string,"organization_id"?: string,"priority"?: Database["public"]['Enums']["order_priority"],"quote_id"?: string | null,"reason"?: string | null,"report_pdf_path"?: string | null,"safety_version_id"?: string | null,"scheduled_at"?: string | null,"site_id"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_orders_authorization_fk"
      columns: ["organization_id","authorization_id"]
isOneToOne: false
      referencedRelation: "work_authorizations"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_orders_fault_fk"
      columns: ["organization_id","fault_report_id"]
isOneToOne: false
      referencedRelation: "fault_reports"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_organization_id_client_id_site_id_fkey"
      columns: ["organization_id","client_id","site_id"]
isOneToOne: false
      referencedRelation: "client_sites"
      referencedColumns: ["organization_id","client_id","id"]
    },{
      foreignKeyName: "work_orders_organization_id_safety_version_id_fkey"
      columns: ["organization_id","safety_version_id"]
isOneToOne: false
      referencedRelation: "safety_procedure_versions"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_quote_fk"
      columns: ["organization_id","quote_id"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_receptions": {
                  Row: {
                    "channel": string,"client_user_id": string | null,"comment": string | null,"created_at": string,"created_by": string | null,"decision": Database["public"]['Enums']["reception_decision"],"id": string,"is_active": boolean,"organization_id": string,"report_pdf_path": string | null,"signature_path": string | null,"signed_at": string,"signer_name": string | null,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"client_user_id"?: string | null,"comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"decision": Database["public"]['Enums']["reception_decision"],"id"?: string,"is_active"?: boolean,"organization_id": string,"report_pdf_path"?: string | null,"signature_path"?: string | null,"signed_at"?: string,"signer_name"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "channel"?: string,"client_user_id"?: string | null,"comment"?: string | null,"created_at"?: string,"created_by"?: string | null,"decision"?: Database["public"]['Enums']["reception_decision"],"id"?: string,"is_active"?: boolean,"organization_id"?: string,"report_pdf_path"?: string | null,"signature_path"?: string | null,"signed_at"?: string,"signer_name"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_receptions_client_user_id_fkey"
      columns: ["client_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_receptions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_receptions_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "order_cost_summary"
      referencedColumns: ["organization_id","work_order_id"]
    },{
      foreignKeyName: "work_receptions_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_receptions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "analytics_calificaciones": {
                  Row: {
                    "cliente": string | null,"comentario": string | null,"fecha": string,"numero_orden": string,"organizacion": string,"puntaje": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_costos": {
                  Row: {
                    "costo_mano_obra": number | null,"costo_repuestos": number | null,"margen": number | null,"numero_orden": string,"organizacion": string,"precio_repuestos": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_gastos": {
                  Row: {
                    "categoria": string | null,"estado": string | null,"facturable": boolean,"fecha": string,"moneda": string | null,"monto": number,"numero_orden": string,"organizacion": string,"proveedor": string | null,"reembolsable": boolean,"tecnico": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_mediciones": {
                  Row: {
                    "equipo": string | null,"fuera_de_rango": boolean,"maximo": number | null,"minimo": number | null,"numero_orden": string,"organizacion": string,"punto_control": string,"registrado": string,"tipo_equipo": string | null,"unidad": string | null,"valor": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_ordenes": {
                  Row: {
                    "cliente": string | null,"estado": string | null,"fin": string | null,"inicio": string | null,"numero": string,"organizacion": string,"prioridad": string | null,"programada": string | null,"provincia": string | null,"sede": string | null,"tecnico_lider": string | null,"tipo": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_vida_util": {
                  Row: {
                    "componente": string,"equipo": string | null,"fecha_reemplazo_estimada": string | null,"instalado": string | null,"organizacion": string,"porcentaje_consumido": number | null,"semaforo": string | null,"vida_anios": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"order_cost_summary": {
                  Row: {
                    "labor_cost": number | null,"number": string,"organization_id": string,"parts_cost": number | null,"parts_price": number | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "labor_cost"?: never,"number"?: string | null,"organization_id"?: string | null,"parts_cost"?: never,"parts_price"?: never,"work_order_id"?: string | null
                         }
                        Update: {
                           "labor_cost"?: never,"number"?: string | null,"organization_id"?: string | null,"parts_cost"?: never,"parts_price"?: never,"work_order_id"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"approve_safety_version":
{ Args: { "p_version": string }; Returns: string
                           },
"auth_assigned_order_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"auth_can_review_expenses":
{ Args: { "p_order": string,"p_org": string }; Returns: boolean
                           },
"auth_client_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"auth_component_org":
{ Args: { "p_component": string }; Returns: string
                           },
"auth_org_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"auth_org_member_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"auth_orgs_with":
{ Args: { "p_code": string }; Returns: string[]
                           },
"authorize_work":
{ Args: { "p_actor": string,"p_authorized_at": string,"p_authorizer": string,"p_energized": boolean,"p_evidence": string,"p_order": string,"p_text": string }; Returns: string
                           },
"compute_preventive_suggestions":
{ Args: { "p_today": string }; Returns: number
                           },
"create_work_order":
{ Args: { "p": Json }; Returns: string
                           },
"decide_quote":
{ Args: { "p_comment": string,"p_decision": string,"p_quote": string }; Returns: Database["public"]['Enums']["quote_status"]
                           },
"expire_quotes":
{ Args: { "p_today": string }; Returns: number
                           },
"has_permission":
{ Args: { "p_code": string,"p_org": string }; Returns: boolean
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_limit": number,"p_window_seconds": number }; Returns: boolean
                           },
"import_rows":
{ Args: { "p_entity": string,"p_org": string,"p_rows": Json }; Returns: number
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"publish_template":
{ Args: { "p_template": string }; Returns: string
                           },
"record_onsite_reception":
{ Args: { "p_comment": string,"p_decision": Database["public"]['Enums']["reception_decision"],"p_order": string,"p_signature_path": string,"p_signer_name": string }; Returns: string
                           },
"record_reception":
{ Args: { "p_comment": string,"p_decision": Database["public"]['Enums']["reception_decision"],"p_order": string,"p_request_next"?: boolean,"p_signature_path": string }; Returns: string
                           },
"replace_component":
{ Args: { "p_component": string,"p_evidence"?: string,"p_reason": string,"p_replaced_on": string }; Returns: string
                           },
"usable_safety_version":
{ Args: { "p_equipment_type": string,"p_kind": Database["public"]['Enums']["maintenance_kind"],"p_org": string }; Returns: string
                           }
          }
          Enums: {
            "app_locale": "es"|"en","complaint_status": "open"|"in_review"|"resolved"|"closed","control_data_type": "number"|"boolean"|"text"|"option"|"photo","cr_province": "san_jose"|"alajuela"|"cartago"|"heredia"|"guanacaste"|"puntarenas"|"limon","equipment_status": "operational"|"faulty"|"out_of_service","expense_status": "draft"|"submitted"|"approved"|"rejected"|"corrected","gps_policy": "required"|"optional","gps_status": "ok"|"denied"|"unavailable"|"inaccurate","id_type": "fisica"|"juridica"|"dimex"|"nite","life_source": "manufacturer"|"internal_policy"|"client","maintenance_kind": "preventive"|"corrective"|"any","membership_status": "active"|"suspended","order_kind": "preventive"|"corrective","order_priority": "low"|"medium"|"high"|"urgent","order_status": "diagnosis"|"awaiting_approval"|"approved"|"scheduled"|"in_progress"|"stopped"|"completed"|"pending_acceptance"|"accepted"|"rejected"|"cancelled","photo_moment": "before"|"during"|"after","quote_status": "draft"|"sent"|"approved"|"rejected"|"expired","reception_decision": "accepted"|"accepted_with_notes"|"rejected","risk_kind": "height"|"electrical_energy"|"unexpected_start"|"residual_energy"|"fluids"|"confined_space"|"other","safety_response_type": "confirm"|"yes_no"|"text"|"photo","safety_step_kind": "risk_assessment"|"loto"|"verification"|"permit"|"ppe"|"other","safety_version_status": "draft"|"approved"|"retired","template_status": "draft"|"active"|"retired","urgency": "low"|"medium"|"high"|"urgent","user_type": "internal"|"client","woe_status": "pending"|"in_progress"|"done"|"not_done"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_locale": ["es", "en"],"complaint_status": ["open", "in_review", "resolved", "closed"],"control_data_type": ["number", "boolean", "text", "option", "photo"],"cr_province": ["san_jose", "alajuela", "cartago", "heredia", "guanacaste", "puntarenas", "limon"],"equipment_status": ["operational", "faulty", "out_of_service"],"expense_status": ["draft", "submitted", "approved", "rejected", "corrected"],"gps_policy": ["required", "optional"],"gps_status": ["ok", "denied", "unavailable", "inaccurate"],"id_type": ["fisica", "juridica", "dimex", "nite"],"life_source": ["manufacturer", "internal_policy", "client"],"maintenance_kind": ["preventive", "corrective", "any"],"membership_status": ["active", "suspended"],"order_kind": ["preventive", "corrective"],"order_priority": ["low", "medium", "high", "urgent"],"order_status": ["diagnosis", "awaiting_approval", "approved", "scheduled", "in_progress", "stopped", "completed", "pending_acceptance", "accepted", "rejected", "cancelled"],"photo_moment": ["before", "during", "after"],"quote_status": ["draft", "sent", "approved", "rejected", "expired"],"reception_decision": ["accepted", "accepted_with_notes", "rejected"],"risk_kind": ["height", "electrical_energy", "unexpected_start", "residual_energy", "fluids", "confined_space", "other"],"safety_response_type": ["confirm", "yes_no", "text", "photo"],"safety_step_kind": ["risk_assessment", "loto", "verification", "permit", "ppe", "other"],"safety_version_status": ["draft", "approved", "retired"],"template_status": ["draft", "active", "retired"],"urgency": ["low", "medium", "high", "urgent"],"user_type": ["internal", "client"],"woe_status": ["pending", "in_progress", "done", "not_done"]
          }
        }
} as const
